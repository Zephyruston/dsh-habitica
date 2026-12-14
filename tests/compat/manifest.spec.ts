import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { satisfies } from 'semver'
import { test } from 'vitest'

interface CompatibilityLine {
  id: string
  range: string
  markers: string[]
}

interface Compatibility {
  schemaVersion: number
  lines: CompatibilityLine[]
  current: string
  pins: Record<string, string>
  peers: Record<string, string>
  probes: { admit: string[]; refuse: string[] }
}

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

const compatibility = JSON.parse(readFileSync(new URL('../../compatibility.json', import.meta.url), 'utf8')) as Compatibility
const union = compatibility.lines.map(line => line.range).join(' || ')

const clean = (path: string): string => path.replace(/^\.\//, '')

const exists = (path: string): boolean => {
  try {
    readFileSync(new URL(`../../${path}`, import.meta.url))
    return true
  } catch {
    return false
  }
}

const source = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8')

test('every @deepseek-ai devDependency is pinned exactly, never a range', () => {
  for (const [name, version] of Object.entries(manifest.devDependencies)) {
    if (!name.startsWith('@deepseek-ai/')) continue
    assert.match(version, /^\d/, `${name} must be an exact pin, got ${version}`)
  }
})

test('compatibility.json is the single source of truth for the supported dsh lines', () => {
  assert.equal(compatibility.schemaVersion, 1)
  assert.equal(manifest.engines.dsh, union)
  assert.ok(compatibility.lines.some(line => line.id === compatibility.current), `${compatibility.current} must name a supported line`)
  for (const [name, range] of Object.entries(compatibility.peers)) {
    assert.equal(manifest.peerDependencies[name], range, `${name} peer must equal ${range}`)
  }
  for (const [name, pin] of Object.entries(compatibility.pins)) {
    assert.equal(manifest.devDependencies[name], pin, `${name} must be pinned exactly at ${pin}`)
  }
  for (const version of compatibility.probes.admit) {
    assert.ok(satisfies(version, union), `${version} must satisfy ${union}`)
  }
  for (const version of compatibility.probes.refuse) {
    assert.equal(satisfies(version, union), false, `${version} must not satisfy ${union}`)
  }
})

test('the host route carries the source marker for every supported dsh line', () => {
  const route = source('src/host/route.ts')
  for (const line of compatibility.lines) {
    for (const marker of line.markers) {
      assert.ok(route.includes(marker), `${line.id} marker ${JSON.stringify(marker)} must appear in src/host/route.ts`)
    }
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
