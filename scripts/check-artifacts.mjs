// Post-build artifact sentinels, paired with monorepo scripts/build-all.mjs: the client bundle must open
// with the __ModuleLoader__ banner, and both lib artifacts must parse as standalone JS (node --check).
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const node = process.execPath

const client = readFileSync(join(root, 'lib', 'client.js'), 'utf8')
if (!client.startsWith('window.__ModuleLoader__.load(')) {
  throw new Error('lib/client.js does not start with the __ModuleLoader__.load banner')
}
for (const file of ['lib/index.js', 'lib/client.js']) {
  execFileSync(node, ['--check', join(root, file)], { stdio: 'inherit' })
}
console.log('==> artifacts: __ModuleLoader__ banner + node --check passed')
