#!/usr/bin/env node
import { existsSync, lstatSync, readFileSync, readdirSync, renameSync, rmdirSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { delimiter, join, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { isMap, isScalar, isSeq, parseDocument } from 'yaml'

const root = fileURLToPath(new URL('..', import.meta.url))
const args = process.argv.slice(2)
const target = args[0]

if (args.length !== 1 || (target !== 'web' && target !== 'desktop')) {
  console.error('usage: pnpm run unregister <web|desktop>')
  process.exit(1)
}

const fail = message => {
  console.error(`unregister: ${message}`)
  process.exit(1)
}

const readJson = (path, label) => {
  try {
    return JSON.parse(readFileSync(path, 'utf8'))
  } catch (error) {
    return fail(`cannot read ${label} ${path}: ${error.message}`)
  }
}

const writeAtomic = (path, text, mode) => {
  const temporary = `${path}.unregister-${process.pid}`
  try {
    writeFileSync(temporary, text, { mode })
    renameSync(temporary, path)
  } catch (error) {
    rmSync(temporary, { force: true })
    throw error
  }
}

const lstatOrNull = path => {
  try {
    return lstatSync(path)
  } catch (error) {
    if (error.code === 'ENOENT') return null
    throw error
  }
}

const isExecutable = path => {
  try {
    const stats = statSync(path)
    return stats.isFile() && (stats.mode & 0o111) !== 0
  } catch {
    return false
  }
}

const findExecutable = command => {
  for (const directory of (process.env.PATH ?? '').split(delimiter)) {
    if (directory === '') continue
    const candidate = join(directory, command)
    if (isExecutable(candidate)) return candidate
  }
  return undefined
}

const home = process.env.HOME ?? homedir()
const expandHome = value => (value === '~' ? home : value.startsWith('~/') ? join(home, value.slice(2)) : value)
const dshHome = resolve(expandHome(process.env.DSH_HOME ?? join(home, '.dsh')))
const profileDir = join(dshHome, 'profiles', target)
const profileManifestPath = join(profileDir, 'package.json')

if (!existsSync(profileManifestPath)) {
  console.log(`unregister: ${target} profile is not initialized at ${profileDir}; nothing to uninstall`)
  process.exit(0)
}

const packageManifest = readJson(join(root, 'package.json'), 'package manifest')
const packageName = packageManifest.name
if (typeof packageName !== 'string' || packageName === '') fail('package.json has no name')

const entryIds = new Set()
const moduleNames = new Set([packageName])
try {
  const document = parseDocument(readFileSync(join(root, 'cordis.patch.yml'), 'utf8'))
  if (isSeq(document.contents)) {
    for (const patch of document.contents.items) {
      if (!isMap(patch)) continue
      const insert = patch.get('insert')
      if (!isSeq(insert)) continue
      for (const row of insert.items) {
        if (!isMap(row)) continue
        const id = row.get('id')
        const name = row.get('name')
        if (typeof id === 'string') entryIds.add(id)
        if (typeof name === 'string') moduleNames.add(name)
      }
    }
  }
} catch {
  // An unreadable bundle patch still matches overrides by module name.
}
if (entryIds.size === 0) entryIds.add(packageName)

const packageNames = new Set(moduleNames)
const dependencyFields = ['dependencies', 'devDependencies', 'optionalDependencies']
const actions = []
const problems = []
const profileManifest = readJson(profileManifestPath, 'profile manifest')

const installedDependencies = [...packageNames].filter(name =>
  profileManifest.dependencies !== null
  && typeof profileManifest.dependencies === 'object'
  && Object.hasOwn(profileManifest.dependencies, name))

if (installedDependencies.length > 0) {
  const resolveDsh = () => {
    if (target === 'web') {
      const dsh = findExecutable('dsh')
      if (dsh !== undefined) return [dsh]
      const bunx = findExecutable('bunx')
      if (bunx !== undefined) return [bunx, '@deepseek-ai/dsh']
      return undefined
    }
    for (const candidate of [process.env.DSH_DESKTOP_BIN, join(home, '.local', 'bin', 'dsh'), '/usr/local/bin/dsh']) {
      if (typeof candidate === 'string' && candidate !== '' && isExecutable(candidate)) return [candidate]
    }
    const dsh = findExecutable('dsh')
    return dsh === undefined ? undefined : [dsh]
  }
  const command = resolveDsh()
  if (command === undefined) {
    fail(target === 'web'
      ? 'dsh CLI not found; install @deepseek-ai/dsh first'
      : 'Desktop dsh command not found; install it from Desktop\'s "Manage dsh Command..." menu or set DSH_DESKTOP_BIN')
  }
  const [executable, ...prefix] = command
  const result = spawnSync(executable, [...prefix, 'plugin', '--profile', target, 'remove', ...installedDependencies], {
    stdio: 'inherit',
    env: { ...process.env, DSH_HOME: dshHome },
  })
  if (result.error !== undefined) fail(`could not run ${executable}: ${result.error.message}`)
  if (result.status !== 0) fail(`dsh plugin remove failed (exit ${String(result.status ?? 'unexpected')}); the profile was not cleaned`)
  for (const name of installedDependencies) actions.push(`removed ${name} from the ${target} profile (dsh plugin remove)`)
}

const manifest = readJson(profileManifestPath, 'profile manifest')
let manifestChanged = false

for (const field of dependencyFields) {
  const section = manifest[field]
  if (section === null || typeof section !== 'object' || Array.isArray(section)) continue
  for (const name of packageNames) {
    if (!Object.hasOwn(section, name)) continue
    delete section[name]
    manifestChanged = true
    actions.push(`removed ${name} from package.json ${field}`)
  }
}

const profileSection = manifest.dsh?.profile
if (profileSection !== null && typeof profileSection === 'object' && Array.isArray(profileSection.bundles)) {
  const removedBundles = profileSection.bundles.filter(name => packageNames.has(name))
  if (removedBundles.length > 0) {
    profileSection.bundles = profileSection.bundles.filter(name => !packageNames.has(name))
    manifestChanged = true
    actions.push(`removed ${removedBundles.join(', ')} from package.json dsh.profile.bundles`)
  }
}

if (manifestChanged) {
  try {
    writeAtomic(profileManifestPath, `${JSON.stringify(manifest, undefined, 2)}\n`, 0o600)
  } catch (error) {
    problems.push(`cannot update ${profileManifestPath}: ${error.message}`)
  }
}

for (const name of packageNames) {
  const entry = join(profileDir, 'node_modules', name)
  let stats
  try {
    stats = lstatOrNull(entry)
  } catch (error) {
    problems.push(`cannot inspect ${entry}: ${error.message}`)
    continue
  }
  if (stats === null) continue
  try {
    if (stats.isSymbolicLink()) unlinkSync(entry)
    else rmSync(entry, { recursive: true, force: true })
    actions.push(`removed node_modules/${name}`)
    if (name.startsWith('@')) {
      const scopeDir = join(profileDir, 'node_modules', name.split('/')[0])
      try {
        if (readdirSync(scopeDir).length === 0) rmdirSync(scopeDir)
      } catch {
        // The scope directory is optional cleanup.
      }
    }
  } catch (error) {
    problems.push(`cannot remove node_modules/${name}: ${error.message}`)
  }
}

const lockPath = join(profileDir, 'pnpm-lock.yaml')

const lockfileMentionsPlugin = () => {
  if (!existsSync(lockPath)) return false
  let text
  try {
    text = readFileSync(lockPath, 'utf8')
  } catch (error) {
    problems.push(`cannot read ${lockPath}: ${error.message}`)
    return false
  }
  const fallback = () => [...packageNames].some(name => text.includes(name))
  let value
  try {
    const document = parseDocument(text)
    if (document.errors.length > 0) return fallback()
    value = document.toJS()
  } catch {
    return fallback()
  }
  if (value === null || typeof value !== 'object') return false
  const refers = key => typeof key === 'string' && [...packageNames].some(name => key === name || key.startsWith(`${name}@`))
  const importers = value.importers
  if (importers !== null && typeof importers === 'object') {
    for (const importer of Object.values(importers)) {
      if (importer === null || typeof importer !== 'object') continue
      for (const field of dependencyFields) {
        const section = importer[field]
        if (section !== null && typeof section === 'object' && Object.keys(section).some(refers)) return true
      }
    }
  }
  for (const field of ['packages', 'snapshots', 'dependencies']) {
    const section = value[field]
    if (section !== null && typeof section === 'object' && Object.keys(section).some(refers)) return true
  }
  return false
}

if (lockfileMentionsPlugin()) {
  const pnpm = findExecutable('pnpm')
  if (pnpm === undefined) {
    problems.push('pnpm-lock.yaml still references the plugin and pnpm is not on PATH')
  } else {
    const result = spawnSync(pnpm, ['install', '--lockfile-only', '--ignore-scripts'], {
      cwd: profileDir,
      stdio: 'inherit',
      env: { ...process.env, CI: '1' },
    })
    if (result.status === 0 && !lockfileMentionsPlugin()) actions.push('pruned pnpm-lock.yaml')
    else problems.push('pnpm-lock.yaml still references the plugin')
  }
}

const patchPaths = [join(profileDir, 'cordis.patch.yml'), join(dshHome, 'cordis.patch.yml')]
const parsePatch = text => parseDocument(text, { customTags: [{ tag: 'tag:yaml.org,2002:js', resolve: value => value }] })
const matchesPluginPatch = item => {
  if (!isMap(item) || item.has('insert')) return false
  const id = item.get('id')
  const name = item.get('name')
  return (typeof id === 'string' && entryIds.has(id)) || (typeof name === 'string' && moduleNames.has(name))
}
const leadingComments = text => {
  const lines = text.split('\n')
  let count = 0
  while (count < lines.length) {
    const line = lines[count].trim()
    if (line !== '' && !line.startsWith('#')) break
    count += 1
  }
  return count === 0 ? '' : `${lines.slice(0, count).join('\n')}\n`
}

for (const path of patchPaths) {
  if (!existsSync(path)) continue
  let text
  try {
    text = readFileSync(path, 'utf8')
  } catch (error) {
    problems.push(`cannot read ${path}: ${error.message}`)
    continue
  }
  const document = parsePatch(text)
  if (document.errors.length > 0) {
    problems.push(`cannot parse ${path}: ${document.errors[0].message}`)
    continue
  }
  if (!isSeq(document.contents)) continue
  let removed = 0
  const items = document.contents.items
  for (let index = items.length - 1; index >= 0; index -= 1) {
    if (!matchesPluginPatch(items[index])) continue
    items.splice(index, 1)
    removed += 1
  }
  if (removed === 0) continue
  const header = leadingComments(text)
  let output = String(document)
  if (header !== '' && !output.startsWith(header)) output = `${header}${output}`
  try {
    writeFileSync(path, output, { mode: statSync(path).mode & 0o777 })
    actions.push(`removed ${removed} plugin override${removed === 1 ? '' : 's'} from ${path}`)
  } catch (error) {
    problems.push(`cannot update ${path}: ${error.message}`)
  }
}

const compatibilityPath = join(profileDir, 'compatibility.json')
if (existsSync(compatibilityPath)) {
  let text
  try {
    text = readFileSync(compatibilityPath, 'utf8')
  } catch (error) {
    problems.push(`cannot read ${compatibilityPath}: ${error.message}`)
    text = undefined
  }
  if (text !== undefined) {
    let data
    let parsed = false
    try {
      data = JSON.parse(text)
      parsed = data !== null && typeof data === 'object' && !Array.isArray(data)
    } catch {
      parsed = false
    }
    if (parsed) {
      let removed = 0
      for (const key of Object.keys(data)) {
        const separator = key.lastIndexOf('@')
        if (separator > 0 && packageNames.has(key.slice(0, separator))) {
          delete data[key]
          removed += 1
        }
      }
      if (removed > 0) {
        try {
          writeAtomic(compatibilityPath, `${JSON.stringify(data, undefined, 2)}\n`, 0o600)
          actions.push(`removed ${removed} version exemption${removed === 1 ? '' : 's'} from ${compatibilityPath}`)
        } catch (error) {
          problems.push(`cannot update ${compatibilityPath}: ${error.message}`)
        }
      }
    } else if ([...packageNames].some(name => text.includes(name))) {
      problems.push(`cannot parse ${compatibilityPath} while cleaning plugin exemptions`)
    }
  }
}

const workspacePath = join(profileDir, 'pnpm-workspace.yaml')
if (existsSync(workspacePath)) {
  let text
  try {
    text = readFileSync(workspacePath, 'utf8')
  } catch (error) {
    problems.push(`cannot read ${workspacePath}: ${error.message}`)
    text = undefined
  }
  if (text !== undefined) {
    const document = parseDocument(text)
    if (document.errors.length > 0) {
      if ([...packageNames].some(name => text.includes(name))) {
        problems.push(`cannot parse ${workspacePath} while cleaning plugin allowBuilds entries`)
      }
    } else if (isMap(document.contents)) {
      const allow = document.get('allowBuilds')
      if (isMap(allow)) {
        let removed = 0
        for (let index = allow.items.length - 1; index >= 0; index -= 1) {
          const { key } = allow.items[index]
          if (isScalar(key) && typeof key.value === 'string' && packageNames.has(key.value)) {
            allow.items.splice(index, 1)
            removed += 1
          }
        }
        if (removed > 0) {
          if (allow.items.length === 0) {
            const position = document.contents.items.findIndex(pair => isScalar(pair.key) && pair.key.value === 'allowBuilds')
            if (position >= 0) document.contents.items.splice(position, 1)
          }
          try {
            writeFileSync(workspacePath, String(document), { mode: statSync(workspacePath).mode & 0o777 })
            actions.push(`removed ${removed} plugin allowBuilds entr${removed === 1 ? 'y' : 'ies'} from ${workspacePath}`)
          } catch (error) {
            problems.push(`cannot update ${workspacePath}: ${error.message}`)
          }
        }
      }
    }
  }
}

const verify = () => {
  let finalManifest
  try {
    finalManifest = JSON.parse(readFileSync(profileManifestPath, 'utf8'))
  } catch (error) {
    problems.push(`cannot verify ${profileManifestPath}: ${error.message}`)
    return
  }
  for (const field of dependencyFields) {
    const section = finalManifest[field]
    if (section === null || typeof section !== 'object' || Array.isArray(section)) continue
    for (const name of packageNames) {
      if (Object.hasOwn(section, name)) problems.push(`package.json ${field} still lists ${name}`)
    }
  }
  const bundles = finalManifest.dsh?.profile?.bundles
  if (Array.isArray(bundles)) {
    for (const name of bundles) {
      if (packageNames.has(name)) problems.push(`package.json dsh.profile.bundles still lists ${name}`)
    }
  }
  for (const name of packageNames) {
    try {
      if (lstatOrNull(join(profileDir, 'node_modules', name)) !== null) problems.push(`node_modules/${name} still exists`)
    } catch (error) {
      problems.push(`cannot verify node_modules/${name}: ${error.message}`)
    }
  }
  if (lockfileMentionsPlugin()) problems.push('pnpm-lock.yaml still references the plugin')
  for (const path of patchPaths) {
    if (!existsSync(path)) continue
    let document
    try {
      document = parsePatch(readFileSync(path, 'utf8'))
    } catch (error) {
      problems.push(`cannot verify ${path}: ${error.message}`)
      continue
    }
    if (document.errors.length > 0 || !isSeq(document.contents)) continue
    if (document.contents.items.some(matchesPluginPatch)) problems.push(`${path} still has plugin overrides`)
  }
  if (existsSync(compatibilityPath)) {
    try {
      const data = JSON.parse(readFileSync(compatibilityPath, 'utf8'))
      if (data !== null && typeof data === 'object' && !Array.isArray(data)) {
        for (const key of Object.keys(data)) {
          const separator = key.lastIndexOf('@')
          if (separator > 0 && packageNames.has(key.slice(0, separator))) problems.push(`${compatibilityPath} still has an exemption for ${key}`)
        }
      }
    } catch {
      // Parse failures were reported during cleanup.
    }
  }
  if (existsSync(workspacePath)) {
    try {
      const document = parseDocument(readFileSync(workspacePath, 'utf8'))
      const allow = document.errors.length === 0 && isMap(document.contents) ? document.get('allowBuilds') : undefined
      if (isMap(allow)) {
        for (const pair of allow.items) {
          if (isScalar(pair.key) && typeof pair.key.value === 'string' && packageNames.has(pair.key.value)) problems.push(`${workspacePath} allowBuilds still lists ${pair.key.value}`)
        }
      }
    } catch {
      // Parse failures were reported during cleanup.
    }
  }
}

verify()

if (actions.length === 0 && problems.length === 0) {
  console.log(`unregister: ${packageName} is not installed in the ${target} profile at ${profileDir}; nothing to clean`)
  process.exit(0)
}
for (const action of actions) console.log(`unregister: ${action}`)
if (problems.length > 0) {
  for (const problem of new Set(problems)) console.error(`unregister: ${problem}`)
  process.exit(1)
}
console.log(`unregister: ${packageName} removed cleanly from the ${target} profile at ${profileDir}`)
