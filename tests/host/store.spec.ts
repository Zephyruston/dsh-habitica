import assert from 'node:assert/strict'
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, test } from 'vitest'
import { DEFAULT_HABITICA_CONFIG, type HabiticaConfig } from '../../src/shared/habitica'
import { parseConfigUpdate } from '../../src/host/config'
import { HabiticaConfigError, HabiticaConfigStore, resolveHabiticaConfigPath } from '../../src/host/store'

const dirs: string[] = []

function tempDir(): string {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-habitica-store-'))
  dirs.push(dir)
  return dir
}

function config(overrides: Partial<HabiticaConfig> = {}): HabiticaConfig {
  return {
    baseUrl: 'https://habitica.example',
    userId: 'user-1',
    apiToken: 'token-1',
    clientName: 'dsh-test',
    requestTimeoutMs: 15_000,
    taskLimit: 100,
    ...overrides,
  }
}

afterEach(() => {
  while (dirs.length > 0) {
    const dir = dirs.pop()
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  }
})

test('the config path follows DSH_HOME and falls back to the home directory', () => {
  assert.equal(resolveHabiticaConfigPath({ DSH_HOME: '/tmp/dsh-home' }), '/tmp/dsh-home/habitica/config.json')
  assert.match(resolveHabiticaConfigPath({ DSH_HOME: '  ' }), /\.dsh\/habitica\/config\.json$/)
  assert.match(resolveHabiticaConfigPath({}), /\.dsh\/habitica\/config\.json$/)
})

test('the store returns defaults when no config file exists and round-trips writes', () => {
  const path = join(tempDir(), 'habitica', 'config.json')
  const store = new HabiticaConfigStore(path)
  assert.deepEqual(store.read(), DEFAULT_HABITICA_CONFIG)
  store.write(config())
  assert.deepEqual(store.read(), config())
  assert.deepEqual(JSON.parse(readFileSync(path, 'utf8')), config())
})

test('the store rejects unreadable or malformed configuration files', () => {
  const dir = tempDir()
  const path = join(dir, 'config.json')
  writeFileSync(path, '{')
  const store = new HabiticaConfigStore(path)
  assert.throws(() => store.read(), HabiticaConfigError)
  writeFileSync(path, JSON.stringify({ taskLimit: 'many' }))
  assert.throws(() => store.read(), HabiticaConfigError)
})

test('legacy config migrates once into the new file', () => {
  const dir = tempDir()
  const path = join(dir, 'habitica', 'config.json')
  const store = new HabiticaConfigStore(path)
  store.migrateLegacy({ ...DEFAULT_HABITICA_CONFIG })
  assert.equal(existsSync(path), false)
  store.migrateLegacy(config())
  assert.deepEqual(store.read(), config())
  const replacement = config({ userId: 'user-2' })
  store.write(replacement)
  store.migrateLegacy(config({ userId: 'stale' }))
  assert.deepEqual(store.read(), replacement)
})

test('config updates validate every field and preserve the stored token when blank', () => {
  const existing = config()
  assert.deepEqual(parseConfigUpdate({
    baseUrl: ' https://habitica.example ',
    userId: ' user-2 ',
    apiToken: ' token-2 ',
    clientName: ' dsh-next ',
    requestTimeoutMs: 12_000,
    taskLimit: 50,
  }, existing), config({
    baseUrl: ' https://habitica.example ',
    userId: 'user-2',
    apiToken: 'token-2',
    clientName: 'dsh-next',
    requestTimeoutMs: 12_000,
    taskLimit: 50,
  }))
  assert.deepEqual(parseConfigUpdate({
    baseUrl: 'https://habitica.example',
    userId: 'user-2',
    apiToken: '',
    clientName: 'dsh-next',
    requestTimeoutMs: 12_000,
    taskLimit: 50,
  }, existing), config({ userId: 'user-2', clientName: 'dsh-next', requestTimeoutMs: 12_000, taskLimit: 50 }))
  assert.deepEqual(parseConfigUpdate({
    baseUrl: 'https://habitica.example',
    userId: 'user-2',
    clientName: 'dsh-next',
    requestTimeoutMs: 12_000,
    taskLimit: 50,
  }, existing), config({ userId: 'user-2', clientName: 'dsh-next', requestTimeoutMs: 12_000, taskLimit: 50 }))
  assert.equal(parseConfigUpdate(null, existing), undefined)
  assert.equal(parseConfigUpdate({}, existing), undefined)
  assert.equal(parseConfigUpdate({ baseUrl: 'x', userId: 'u', clientName: 'c', requestTimeoutMs: 12_000 }, existing), undefined)
  assert.equal(parseConfigUpdate({ baseUrl: 'x', userId: 'u', clientName: 'c', taskLimit: 50 }, existing), undefined)
  assert.equal(parseConfigUpdate({
    baseUrl: 'x',
    userId: 'u',
    apiToken: 1,
    clientName: 'c',
    requestTimeoutMs: 12_000,
    taskLimit: 50,
  }, existing), undefined)
  assert.equal(parseConfigUpdate({
    baseUrl: 1,
    userId: 'u',
    clientName: 'c',
    requestTimeoutMs: 12_000,
    taskLimit: 50,
  }, existing), undefined)
  assert.equal(parseConfigUpdate({
    baseUrl: 'x',
    userId: 'u',
    clientName: '   ',
    requestTimeoutMs: 12_000,
    taskLimit: 50,
  }, existing), undefined)
})
