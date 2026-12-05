import { describe, expect, it } from 'vitest'
import { applyDeployConfig, parseDeployEnv } from '../../scripts/cloudflare-deploy-config.mjs'

describe('cloudflare deploy config', () => {
  it('parses required deploy variables and applies defaults', () => {
    const env = parseDeployEnv({
      DEPLOY_D1_DATABASE_ID: ' d1-id ',
      DEPLOY_KV_NAMESPACE_ID: ' kv-id ',
      DEPLOY_D1_DATABASE_NAME: '   ',
      DEPLOY_R2_BUCKET_NAME: '',
    })

    expect(env).toEqual({
      DEPLOY_D1_DATABASE_ID: 'd1-id',
      DEPLOY_KV_NAMESPACE_ID: 'kv-id',
      DEPLOY_KV_PREVIEW_NAMESPACE_ID: undefined,
      DEPLOY_D1_DATABASE_NAME: 'sink',
      DEPLOY_R2_BUCKET_NAME: undefined,
      DEPLOY_R2_PREVIEW_BUCKET_NAME: undefined,
      DEPLOY_ANALYTICS_DATASET: 'sink',
    })
  })

  it('reports missing required build variables with actionable Workers Builds guidance', () => {
    expect(() => parseDeployEnv({ DEPLOY_D1_DATABASE_ID: '   ' })).toThrowError(
      /Missing or empty required deploy variable\(s\): DEPLOY_D1_DATABASE_ID, DEPLOY_KV_NAMESPACE_ID\.[\s\S]*Build settings \(Settings -> Build -> Variables and secrets\)/,
    )
  })

  it('applies bindings and strips R2 when DEPLOY_R2_BUCKET_NAME is unset', () => {
    const baseConfig = {
      d1_databases: [{ binding: 'DB', database_id: 'old', database_name: 'old' }],
      kv_namespaces: [{ binding: 'KV', id: 'old', preview_id: 'old' }],
      analytics_engine_datasets: [{ binding: 'ANALYTICS', dataset: 'old' }],
      r2_buckets: [{ binding: 'R2', bucket_name: 'old', preview_bucket_name: 'old' }],
    }

    const result = applyDeployConfig(baseConfig, parseDeployEnv({
      DEPLOY_D1_DATABASE_ID: 'd1-prod',
      DEPLOY_KV_NAMESPACE_ID: 'kv-prod',
      DEPLOY_ANALYTICS_DATASET: 'sink_prod',
    }))

    expect(result.d1_databases[0]).toMatchObject({ database_id: 'd1-prod', database_name: 'sink' })
    expect(result.kv_namespaces[0]).toMatchObject({ id: 'kv-prod', preview_id: 'kv-prod' })
    expect(result.analytics_engine_datasets[0]).toMatchObject({ dataset: 'sink_prod' })
    expect(result.r2_buckets).toEqual([])
  })
})
