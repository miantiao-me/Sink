import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { parse, printParseErrorCode } from 'jsonc-parser'
import { z } from 'zod'

const rootDir = new URL('../', import.meta.url)
const sourcePath = new URL('wrangler.jsonc', rootDir)
const envPath = new URL('.env', rootDir)
const outputPath = new URL('wrangler.deploy.jsonc', rootDir)

const requiredFields = new Set(['DEPLOY_D1_DATABASE_ID', 'DEPLOY_KV_NAMESPACE_ID'])

const requiredEnv = z.preprocess(
  value => typeof value === 'string' ? value.trim() : '',
  z.string().min(1),
)

const defaultName = z.preprocess(
  value => typeof value === 'string' && value.trim() === '' ? undefined : value,
  z.string().trim().min(1).default('sink'),
)

const optionalName = z.preprocess(
  value => typeof value === 'string' && value.trim() === '' ? undefined : value,
  z.string().trim().min(1).optional(),
)

const deployEnvSchema = z.object({
  DEPLOY_D1_DATABASE_ID: requiredEnv,
  DEPLOY_KV_NAMESPACE_ID: requiredEnv,
  // Optional Wrangler preview binding; falls back to DEPLOY_KV_NAMESPACE_ID
  DEPLOY_KV_PREVIEW_NAMESPACE_ID: optionalName,
  DEPLOY_D1_DATABASE_NAME: defaultName,
  DEPLOY_R2_BUCKET_NAME: optionalName,
  // Optional Wrangler preview bucket; falls back to DEPLOY_R2_BUCKET_NAME when R2 is enabled
  DEPLOY_R2_PREVIEW_BUCKET_NAME: optionalName,
  DEPLOY_ANALYTICS_DATASET: defaultName,
})

export function parseDeployEnv(rawEnv) {
  const result = deployEnvSchema.safeParse(rawEnv)
  if (result.success)
    return result.data

  const missingRequired = []
  const otherIssues = []

  for (const issue of result.error.issues) {
    const field = issue.path.join('.')
    if (requiredFields.has(field)) {
      if (!missingRequired.includes(field))
        missingRequired.push(field)
    }
    else {
      otherIssues.push(field ? `${field}: ${issue.message}` : issue.message)
    }
  }

  const lines = ['Failed to generate wrangler.deploy.jsonc.']
  if (missingRequired.length > 0)
    lines.push(`Missing or empty required deploy variable(s): ${missingRequired.join(', ')}.`)
  if (otherIssues.length > 0)
    lines.push(`Invalid deploy variable(s): ${otherIssues.join('; ')}.`)

  lines.push(
    '',
    'In Cloudflare Workers, set DEPLOY_* variables under Build settings (Settings -> Build -> Variables and secrets), not under runtime Worker Variables and Secrets. For local deploys, set them in .env.',
    'Guide: https://docs.sink.cool/deployment/workers',
  )

  throw new Error(lines.join('\n'))
}

async function loadEnv() {
  let fileEnv = {}

  try {
    fileEnv = parseEnv(await readFile(envPath, 'utf8'))
  }
  catch (error) {
    if (error.code !== 'ENOENT')
      throw error
  }

  return parseDeployEnv({ ...fileEnv, ...process.env })
}

function getBinding(config, section, binding) {
  const bindings = config[section]
  const match = Array.isArray(bindings)
    ? bindings.find(item => item.binding === binding)
    : undefined

  if (!match)
    throw new Error(`Missing expected ${section} binding "${binding}" in wrangler.jsonc`)

  return match
}

export function applyDeployConfig(config, env) {
  const d1 = getBinding(config, 'd1_databases', 'DB')
  const kv = getBinding(config, 'kv_namespaces', 'KV')
  const analytics = getBinding(config, 'analytics_engine_datasets', 'ANALYTICS')

  d1.database_id = env.DEPLOY_D1_DATABASE_ID
  d1.database_name = env.DEPLOY_D1_DATABASE_NAME
  kv.id = env.DEPLOY_KV_NAMESPACE_ID
  kv.preview_id = env.DEPLOY_KV_PREVIEW_NAMESPACE_ID ?? env.DEPLOY_KV_NAMESPACE_ID
  analytics.dataset = env.DEPLOY_ANALYTICS_DATASET

  if (env.DEPLOY_R2_BUCKET_NAME) {
    const r2 = getBinding(config, 'r2_buckets', 'R2')
    r2.bucket_name = env.DEPLOY_R2_BUCKET_NAME
    r2.preview_bucket_name = env.DEPLOY_R2_PREVIEW_BUCKET_NAME ?? env.DEPLOY_R2_BUCKET_NAME
  }
  else {
    config.r2_buckets = config.r2_buckets.filter(({ binding }) => binding !== 'R2')
  }

  return config
}

async function main() {
  const source = await readFile(sourcePath, 'utf8')
  const parseErrors = []
  const config = parse(source, parseErrors, { allowTrailingComma: true })

  if (parseErrors.length > 0) {
    const details = parseErrors
      .map(error => `${printParseErrorCode(error.error)} at offset ${error.offset}`)
      .join(', ')
    throw new Error(`Failed to parse wrangler.jsonc: ${details}`)
  }

  const env = await loadEnv()
  applyDeployConfig(config, env)
  await writeFile(outputPath, `${JSON.stringify(config, null, 2)}\n`, 'utf8')
}

const isEntrypoint = Boolean(process.argv[1]) && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)

if (isEntrypoint) {
  main().catch((error) => {
    console.error(error instanceof Error ? error.message : error)
    process.exitCode = 1
  })
}
