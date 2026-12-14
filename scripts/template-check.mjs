#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { execFileSync } from 'node:child_process'

const repoRoot = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const strict = args.includes('--strict')
const templateOption = (() => {
  const index = args.indexOf('--template')
  return index >= 0 ? args[index + 1] : undefined
})()

const readText = path => {
  try {
    return readFileSync(path, 'utf8')
  } catch {
    return null
  }
}
const readJson = path => {
  const text = readText(path)
  if (text === null) return null
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}
const git = (cwd, args) => {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim()
  } catch {
    return null
  }
}
const normalize = (text, replacements) => {
  let normalized = text
  for (const { from, to } of [...(replacements ?? [])].reverse()) normalized = normalized.split(to).join(from)
  return normalized
}
const sourceOf = root => {
  const chunks = []
  for (const base of ['src/host', 'packages/host/src']) {
    const dir = join(root, base)
    if (!existsSync(dir)) continue
    const walk = (current, depth) => {
      if (depth > 3) return
      for (const entry of readdirSync(current, { withFileTypes: true })) {
        if (entry.name === 'node_modules' || entry.name === '.git') continue
        const path = join(current, entry.name)
        if (entry.isDirectory()) walk(path, depth + 1)
        else if (/\.(ts|tsx|mts|cts|js|mjs)$/.test(entry.name)) {
          const text = readText(path)
          if (text !== null) chunks.push(text)
        }
      }
    }
    walk(dir, 0)
  }
  return chunks.join('\n')
}

const issues = []
const warnings = []
const fail = message => issues.push(message)
const warn = message => warnings.push(message)

const provenance = readJson(join(repoRoot, '.dsh-template.json'))
const templateBase = resolve(templateOption ?? process.env.DSH_TEMPLATE_HOME ?? join(repoRoot, '..', 'dsh-plugin-template'))
const templateDir = provenance?.templateDir === undefined ? undefined : join(templateBase, provenance.templateDir)
const inferredDir = ['single-package', 'monorepo'].find(dir => existsSync(join(templateBase, dir, 'compatibility.json')))
const template = templateDir !== undefined && existsSync(join(templateDir, 'compatibility.json'))
  ? templateDir
  : (existsSync(join(templateBase, 'compatibility.json')) ? templateBase : (inferredDir === undefined ? null : join(templateBase, inferredDir)))

let currentTag = null
if (provenance === null) warn('.dsh-template.json is missing; template drift cannot be normalized')
if (template === null) {
  warn(`template checkout not found at ${templateBase}; only local consistency is checked`)
} else {
  currentTag = git(template, ['describe', '--tags', '--match', 'dsh-v*', '--abbrev=0'])
  const baseTag = provenance?.source?.baseTag
  if (typeof baseTag === 'string' && currentTag !== null && baseTag !== currentTag) {
    warn(`template advanced: ${baseTag} -> ${currentTag}`)
  }

  const upstreamUpgrading = readText(join(template, 'UPGRADING.md'))
  const localUpgrading = readText(join(repoRoot, 'UPGRADING.md'))
  if (upstreamUpgrading !== null && localUpgrading !== upstreamUpgrading) warn('UPGRADING.md differs from the template')

  const skillRoots = [
    join(template, '.agents', 'skills'),
    join(templateBase, '.agents', 'skills'),
    join(template, '..', '.agents', 'skills'),
    join(templateBase, '..', '.agents', 'skills'),
  ].filter(path => existsSync(path))
  const skillRoot = skillRoots[0]
  if (skillRoot === undefined) {
    warn('template skills not found; skill drift is not checked')
  } else {
    for (const skill of ['dsh-plugin-dev', 'dsh-plugin-publish', 'dsh-plugin-quality']) {
      const upstream = readText(join(skillRoot, skill, 'SKILL.md'))
      const local = readText(join(repoRoot, '.agents', 'skills', skill, 'SKILL.md'))
      if (upstream === null) continue
      if (local === null) {
        warn(`${skill} is missing`)
        continue
      }
      if (normalize(local, provenance?.replacements) !== upstream) warn(`${skill} differs from the template`)
    }
  }

  const upstreamCompatibility = readJson(join(template, 'compatibility.json'))
  const localCompatibility = readJson(join(repoRoot, 'compatibility.json'))
  if (upstreamCompatibility !== null && localCompatibility !== null) {
    const localLines = new Set(localCompatibility.lines.map(line => line.id))
    for (const line of upstreamCompatibility.lines) {
      if (!localLines.has(line.id)) warn(`template has a newer dsh line: ${line.id}`)
    }
    if (upstreamCompatibility.current !== localCompatibility.current) {
      warn(`current dsh line differs: local ${localCompatibility.current}, template ${upstreamCompatibility.current}`)
    }
  }

  const agents = readText(join(repoRoot, 'AGENTS.md'))
  if (agents !== null && /union floors|根 AGENTS\.md/.test(agents)) warn('AGENTS.md still contains stale template guidance')
}

const manifest = readJson(join(repoRoot, 'package.json'))
const compatibility = readJson(join(repoRoot, 'compatibility.json'))
if (manifest === null || compatibility === null) {
  warn('package.json or compatibility.json is unreadable; local consistency checks are skipped')
} else {
  const union = compatibility.lines.map(line => line.range).join(' || ')
  if (manifest.engines?.dsh !== union) fail(`engines.dsh must equal the compatibility union ${union}`)
  for (const [name, pin] of Object.entries(compatibility.pins ?? {})) {
    if (manifest.devDependencies?.[name] !== pin) fail(`${name} must be pinned at ${pin}`)
  }
  const manifests = [manifest]
  const packagesDir = join(repoRoot, 'packages')
  if (existsSync(packagesDir)) {
    for (const entry of readdirSync(packagesDir, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      const packageManifest = readJson(join(packagesDir, entry.name, 'package.json'))
      if (packageManifest !== null) manifests.push(packageManifest)
    }
  }
  const peerRange = name => {
    for (const packageManifest of manifests) {
      const range = packageManifest.peerDependencies?.[name]
      if (range !== undefined) return range
    }
    return undefined
  }
  for (const [name, range] of Object.entries(compatibility.peers ?? {})) {
    if (peerRange(name) !== range) fail(`${name} peer must equal ${range}`)
  }
  const source = sourceOf(repoRoot)
  for (const line of compatibility.lines) {
    for (const marker of line.markers ?? []) {
      if (!source.includes(marker)) fail(`${line.id} marker ${JSON.stringify(marker)} is missing from the host source`)
    }
  }
}

console.log(`template-check: ${repoRoot}`)
console.log(`  template: ${template ?? '(not found)'}${currentTag === null ? '' : ` @ ${currentTag}`}`)
console.log(`  base: ${provenance?.source?.baseTag ?? provenance?.source?.baseCommit ?? '(unknown)'}`)
if (issues.length === 0 && warnings.length === 0) console.log('  ok')
for (const message of issues) console.error(`  error: ${message}`)
for (const message of warnings) console.log(`  warning: ${message}`)
if (issues.length > 0 || (strict && warnings.length > 0)) process.exitCode = 1
