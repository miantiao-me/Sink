import { readFileSync } from 'node:fs'
import process from 'node:process'
import { parseEnv } from 'node:util'

import { bindings, defineConfig, triggers } from 'cf/config'

const LOCAL_DEFAULT_D1_ID = 'ef964055-65bf-4b78-b109-ac9c9290ae62'
const LOCAL_DEFAULT_KV_ID = 'ef93d42dc4b34969bab404d2e80f8dd3'

export const LINK_CHECK_WORKER_OUTPUT = 'link-check'

export function getLinkCheckWorkerConfig(workerName: string) {
  return {
    name: `${workerName}-link-check`,
    compatibilityDate: '2026-07-13',
    compatibilityFlags: ['global_fetch_strictly_public'],
    workersDev: false,
    previewUrls: false,
  }
}

// Explicit allowlist of non-secret runtime variables forwarded from build/deploy
// env into Worker plain-text `vars` (so `cf deploy` preserves them across deploys).
// Secrets (`SINK_SITE_TOKEN`, `SINK_WEBHOOK_SECRET`) are
// intentionally excluded and must stay as Worker encrypted Secrets.
const PUBLIC_RUNTIME_VAR_NAMES = [
  'PREVIEW_MODE',
  'SLUG_DEFAULT_LENGTH',
  'KV_BATCH_LIMIT',
  'MAX_URL_LENGTH',
  'HOME_URL',
  'DOMAINS',
  'LINK_PROXY_ENABLED',
] as const

const SERVER_RUNTIME_VAR_NAMES = [
  'OUTBOUND_TRUSTED_ORIGINS',
  'NOT_FOUND_REDIRECT',
  'CF_ACCESS_TEAM_DOMAIN',
  'CF_ACCESS_AUD',
  'ADMIN_EMAILS',
  'SAFE_BROWSING_DOH',
  'WEBHOOK_URL',
  'REDIRECT_STATUS_CODE',
  'LINK_CACHE_TTL',
  'REDIRECT_WITH_QUERY',
  'REDIRECT_NO_STORE',
  'CASE_SENSITIVE',
  'DATASET',
  'IMPORT_REQUEST_LIMIT',
  'LIST_QUERY_LIMIT',
  'DISABLE_BOT_ACCESS_LOG',
  'DISABLE_AUTO_BACKUP',
  'DISABLE_OG',
  'EXPIRED_LINK_RETENTION_DAYS',
  'AI_MODEL',
  'AI_PROMPT',
  'AI_OG_PROMPT',
] as const

export function loadDeployEnv(): Record<string, string | undefined> {
  let fileEnv: Record<string, string | undefined> = {}
  try {
    fileEnv = parseEnv(readFileSync(new URL('.env', import.meta.url), 'utf8'))
  } catch {
    // `.env` is optional (CI/Cloudflare Workers Builds inject env directly).
  }
  return { ...fileEnv, ...process.env }
}

function readOptional(env: Record<string, string | undefined>, key: string): string | undefined {
  const value = env[key]?.trim()
  return value || undefined
}

function resolveFirstEnv(
  env: Record<string, string | undefined>,
  keys: readonly string[],
): string | undefined {
  for (const key of keys) {
    const value = readOptional(env, key)
    if (value !== undefined) return value
  }
  return undefined
}

export function resolveRuntimeVars(
  rawEnv: Record<string, string | undefined>,
): Record<string, string> {
  const vars: Record<string, string> = {}

  for (const name of PUBLIC_RUNTIME_VAR_NAMES) {
    const value = resolveFirstEnv(rawEnv, [
      `SINK_${name}`,
      `NITRO_${name}`,
      `NUXT_PUBLIC_${name}`,
      `NUXT_${name}`,
    ])
    if (value !== undefined) vars[`SINK_${name}`] = value
  }

  for (const name of SERVER_RUNTIME_VAR_NAMES) {
    const value = resolveFirstEnv(rawEnv, [`SINK_${name}`, `NITRO_${name}`, `NUXT_${name}`])
    if (value !== undefined) vars[`SINK_${name}`] = value
  }

  return vars
}

export function resolveDeployBindings(
  rawEnv: Record<string, string | undefined>,
  isPreview: boolean,
) {
  const workerName = readOptional(rawEnv, 'DEPLOY_WORKER_NAME') ?? 'sink'
  const d1Id = readOptional(rawEnv, 'DEPLOY_D1_DATABASE_ID') ?? LOCAL_DEFAULT_D1_ID
  const d1Name = readOptional(rawEnv, 'DEPLOY_D1_DATABASE_NAME') ?? 'sink'
  const kvProdId = readOptional(rawEnv, 'DEPLOY_KV_NAMESPACE_ID') ?? LOCAL_DEFAULT_KV_ID
  const kvId = isPreview
    ? (readOptional(rawEnv, 'DEPLOY_KV_PREVIEW_NAMESPACE_ID') ?? kvProdId)
    : kvProdId
  const analyticsDataset = readOptional(rawEnv, 'DEPLOY_ANALYTICS_DATASET') ?? 'sink'
  const r2ProdBucket = readOptional(rawEnv, 'DEPLOY_R2_BUCKET_NAME')
  const r2Bucket = r2ProdBucket
    ? isPreview
      ? (readOptional(rawEnv, 'DEPLOY_R2_PREVIEW_BUCKET_NAME') ?? r2ProdBucket)
      : r2ProdBucket
    : undefined

  return {
    workerName,
    d1Id,
    d1Name,
    kvId,
    analyticsDataset,
    r2Bucket,
  }
}

export default defineConfig(({ isPreview, mode }) => {
  const deployEnv = loadDeployEnv()
  const resolved = resolveDeployBindings(deployEnv, isPreview)
  const includeLocalR2Fallback = mode === 'test' || mode === 'development'
  const r2Bucket = resolved.r2Bucket ?? (includeLocalR2Fallback ? 'sink' : undefined)
  // Keep Vitest isolated from local `.env` runtime overrides.
  const runtimeVarBindings =
    mode === 'test'
      ? {}
      : Object.fromEntries(
          Object.entries(resolveRuntimeVars(deployEnv)).map(([key, value]) => [
            key,
            bindings.text(value),
          ]),
        )

  return {
    worker: {
      name: mode === 'test' ? 'sink' : resolved.workerName,
      entrypoint: '.output/server/worker.mjs',
      compatibilityDate: '2026-07-13',
      compatibilityFlags: ['nodejs_compat'],
      observability: {
        logs: {
          enabled: true,
          headSamplingRate: 1,
          invocationLogs: false,
        },
        traces: {
          enabled: true,
          headSamplingRate: 0.05,
        },
      },
      assets: {
        htmlHandling: 'drop-trailing-slash',
        runWorkerFirst: ['/', '/api/*', '/_docs/*', '/_assets/*'],
      },
      env: {
        ...runtimeVarBindings,
        ...(mode === 'production'
          ? {
              LINK_CHECK: bindings.worker({
                worker: getLinkCheckWorkerConfig(resolved.workerName).name,
              }),
            }
          : {}),
        ASSETS: bindings.assets(),
        AI: bindings.ai({ dev: { remote: true } }),
        ANALYTICS_SQL: bindings.analyticsSql({ dev: { remote: true } }),
        ANALYTICS: bindings.analyticsEngineDataset({ name: resolved.analyticsDataset }),
        KV: bindings.kv({ id: resolved.kvId }),
        DB: bindings.d1({ id: resolved.d1Id, name: resolved.d1Name }),
        R2: r2Bucket ? bindings.r2({ name: r2Bucket }) : undefined,
      },
      triggers: [triggers.scheduled({ schedule: '0 0 * * *' })],
    },
  }
})
