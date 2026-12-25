import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import process from 'node:process'
import { parseEnv } from 'node:util'

const LOCAL_DEFAULT_D1_ID = 'ef964055-65bf-4b78-b109-ac9c9290ae62'
const LOCAL_PERSIST_DIR = '.wrangler/state'

function loadEnv() {
  let fileEnv = {}
  try {
    fileEnv = parseEnv(readFileSync(new URL('../.env', import.meta.url), 'utf8'))
  } catch {
    // Optional local .env
  }
  return { ...fileEnv, ...process.env }
}

const ALLOWED_FLAGS = new Set(['--local', '--remote', '--quiet'])
const args = process.argv.slice(2)
const unknownFlags = args.filter((arg) => !ALLOWED_FLAGS.has(arg))
const isLocal = args.includes('--local')
const isRemote = args.includes('--remote')
const isQuiet = args.includes('--quiet')

if (unknownFlags.length > 0) {
  console.error(`Unknown option(s): ${unknownFlags.join(', ')}`)
  console.error('Usage: node scripts/db-migrate.mjs <--local|--remote> [--quiet]')
  process.exit(1)
}

if (isLocal === isRemote) {
  console.error('Usage: node scripts/db-migrate.mjs <--local|--remote> [--quiet]')
  process.exit(1)
}

const env = loadEnv()
const databaseId = env.DEPLOY_D1_DATABASE_ID?.trim() || (isLocal ? LOCAL_DEFAULT_D1_ID : '')

if (!databaseId) {
  console.error('Missing DEPLOY_D1_DATABASE_ID for remote D1 migration.')
  process.exit(1)
}

const cfArgs = ['d1', 'migrations', 'apply', databaseId, '--dir', './drizzle']
if (isLocal) cfArgs.push('--local', '--persist-to', LOCAL_PERSIST_DIR)
if (isQuiet) cfArgs.push('--quiet')

execFileSync('cf', cfArgs, {
  stdio: isLocal ? ['ignore', 'inherit', 'inherit'] : 'inherit',
  env: isLocal ? { ...env, CI: 'true' } : env,
})
