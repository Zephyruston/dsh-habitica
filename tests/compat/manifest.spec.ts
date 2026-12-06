import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { satisfies } from 'semver'
import { test } from 'vitest'

const manifest = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
  name: string
  version: string
  icon: string
  engines: { dsh: string }
  files: string[]
  exports: Record<string, unknown>
  peerDependencies: Record<string, string>
  devDependencies: Record<string, string>
  dsh: { bundle: { patch: string } }
}

const clean = (path: string): string => path.replace(/^\.\//, '')

const exists = (path: string): boolean => {
  try {
    readFileSync(new URL(`../../${path}`, import.meta.url))
    return true
  } catch {
    return false
  }
}

test('every @deepseek-ai devDependency is pinned exactly, never a range', () => {
  for (const [name, version] of Object.entries(manifest.devDependencies)) {
    if (!name.startsWith('@deepseek-ai/')) continue
    assert.match(version, /^\d/, `${name} must be an exact pin, got ${version}`)
  }
})

test('engines.dsh admits the floor line and its finals, and refuses older and newer lines', () => {
  const range = manifest.engines.dsh
  for (const admitted of ['0.2.2-rc.1', '0.2.2-rc.2', '0.2.2-rc.3', '0.2.2-rc.4', '0.2.2-rc.5', '0.2.2', '0.2.3']) {
    assert.ok(satisfies(admitted, range), `${admitted} must satisfy ${range}`)
  }
  for (const refused of ['0.1.7', '0.2.0-rc.1', '0.3.0-rc.1', '0.3.0']) {
    assert.equal(satisfies(refused, range), false, `${refused} must not satisfy ${range}`)
  }
})

test('the pinned cordis and schemastery devDependencies sit inside their peer ranges', () => {
  for (const name of ['@deepseek-ai/cordis', '@deepseek-ai/schemastery']) {
    const pin = manifest.devDependencies[name]
    assert.ok(pin !== undefined, `${name} must have a devDependency pin`)
    const range = manifest.peerDependencies[name]
    assert.ok(range !== undefined, `${name} must declare a peer range`)
    assert.ok(satisfies(pin, range, { includePrerelease: true }), `${pin} inside ${range}`)
  }
})

test('the files whitelist covers every artifact the exports and dsh declarations reference', () => {
  const whitelisted = (path: string): boolean =>
    manifest.files.some(entry => entry === path || (entry.endsWith('*') && path.startsWith(entry.slice(0, -1))))
  const patch = clean(manifest.dsh.bundle.patch)
  assert.ok(exists(patch), `dsh.bundle.patch target ${patch} must exist`)
  assert.ok(whitelisted(patch), `${patch} must be in files`)
  for (const value of Object.values(manifest.exports)) {
    const paths = typeof value === 'string' ? [value] : Object.values(value ?? {})
    for (const entry of paths) {
      const path = typeof entry === 'string' ? entry : (entry as { default?: string; types?: string }).default ?? (entry as { types?: string }).types
    if (path === undefined || path.includes('*')) continue
    if (clean(path) === 'package.json') continue
    assert.ok(whitelisted(clean(path)), `exports target ${path} must be in files`)
    }
  }
  assert.ok(manifest.files.includes(manifest.icon), `icon ${manifest.icon} must be in files`)
})
