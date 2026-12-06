import { execFileSync } from 'node:child_process'

const bash = process.env.DSH_TEMPLATE_BASH ?? (process.platform === 'win32' ? 'C:\\Program Files\\Git\\bin\\bash.exe' : 'bash')
const [, , script, ...args] = process.argv
if (script === undefined) {
  console.error('usage: node scripts/run-bash.mjs <script> [args...]')
  process.exit(1)
}
try {
  execFileSync(bash, [script, ...args], { stdio: 'inherit' })
} catch (error) {
  process.exit(error.status ?? 1)
}
