import { readFileSync } from 'node:fs'
import process from 'node:process'
import { parseEnv } from 'node:util'

import { bindings, defineConfig, triggers } from 'cf/config'

const LOCAL_DEFAULT_D1_ID = 'ef964055-65bf-4b78-b109-ac9c9290ae62'
const LOCAL_DEFAULT_KV_ID = 'ef93d42dc4b34969bab404d2e80f8dd3'

function loadDeployEnv(): Record<string, string | undefined> {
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

export function resolveDeployBindings(
  rawEnv: Record<string, string | undefined>,
  isPreview: boolean,
) {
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

  return {
    worker: {
      name: 'sink',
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
