const current = process.argv[2] ?? ''
const published = process.argv[3] ?? ''
if (current !== published) {
  console.log(current)
  process.exit(0)
}
const [core, pre] = current.split('-')
const parts = (core ?? '0.0.0').split('.').map(Number)
if (parts.length !== 3 || parts.some(Number.isNaN)) {
  console.error(`cannot parse version ${current}`)
  process.exit(1)
}
const [major, minor, patch] = parts
if (pre !== undefined) {
  const match = /(\d+)$/.exec(pre)
  const counter = match === null ? 0 : Number(match[1])
  console.log(`${major}.${minor}.${patch}-${pre.slice(0, pre.length - String(counter).length)}${counter + 1}`)
  process.exit(0)
}
console.log(`${major}.${minor}.${patch + 1}`)
