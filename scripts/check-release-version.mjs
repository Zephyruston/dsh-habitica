import { readFileSync } from 'node:fs'

const manifest = JSON.parse(readFileSync('package.json', 'utf8'))
const tag = process.argv[2] ?? ''
const expected = `v${manifest.version}`
if (tag !== expected) {
  console.error(`tag ${tag} does not match package.json version ${manifest.version} (expected ${expected})`)
  process.exit(1)
}
console.log(`tag ${tag} matches package.json version ${manifest.version}`)
