import type { H3Event } from 'nitro/h3'

import { resolveDeployBindings, resolveRuntimeVars } from '../../cloudflare.config'
import { getRuntimeConfig } from '../../server/config/runtime'

describe('cloudflare.config resolveDeployBindings', () => {
  it('uses default local IDs when DEPLOY_* variables are unset', () => {
    const resolved = resolveDeployBindings({}, false)
    expect(resolved.workerName).toBe('sink')
    expect(resolved.d1Name).toBe('sink')
    expect(resolved.analyticsDataset).toBe('sink')
    expect(resolved.r2Bucket).toBeUndefined()
  })

  it('resolves production and preview binding overrides', () => {
    const env = {
      DEPLOY_WORKER_NAME: ' sink-cool ',
      DEPLOY_D1_DATABASE_ID: 'd1-prod-id',
      DEPLOY_D1_DATABASE_NAME: 'sink-prod',
      DEPLOY_KV_NAMESPACE_ID: 'kv-prod-id',
      DEPLOY_KV_PREVIEW_NAMESPACE_ID: 'kv-preview-id',
      DEPLOY_R2_BUCKET_NAME: 'r2-prod',
      DEPLOY_R2_PREVIEW_BUCKET_NAME: 'r2-preview',
      DEPLOY_ANALYTICS_DATASET: 'sink_prod',
    }

    expect(resolveDeployBindings(env, false)).toEqual({
      workerName: 'sink-cool',
      d1Id: 'd1-prod-id',
      d1Name: 'sink-prod',
      kvId: 'kv-prod-id',
      analyticsDataset: 'sink_prod',
      r2Bucket: 'r2-prod',
    })

    expect(resolveDeployBindings(env, true)).toEqual({
      workerName: 'sink-cool',
      d1Id: 'd1-prod-id',
      d1Name: 'sink-prod',
      kvId: 'kv-preview-id',
      analyticsDataset: 'sink_prod',
      r2Bucket: 'r2-preview',
    })
  })
})

describe('cloudflare.config resolveRuntimeVars', () => {
  it('forwards non-secret SINK_* and legacy fallback variables as SINK_* plain-text vars', () => {
    const vars = resolveRuntimeVars({
      SINK_HOME_URL: 'https://sink.example.com',
      NUXT_PUBLIC_DOMAINS: 'go.example.com,s.example.com',
      NUXT_CASE_SENSITIVE: 'true',
      SINK_PREVIEW_MODE: 'false',
      SINK_NOT_FOUND_REDIRECT: '   ',
      // Secrets and build-only/unknown variables must never be forwarded as plain text.
      SINK_SITE_TOKEN: 'super-secret-token',
      NUXT_SITE_TOKEN: 'legacy-secret-token',
      SINK_WEBHOOK_SECRET: 'whsec_secret',
      SINK_API_CORS: 'true',
      UNRELATED_VAR: 'ignored',
    })

    expect(vars).toEqual({
      SINK_HOME_URL: 'https://sink.example.com',
      SINK_DOMAINS: 'go.example.com,s.example.com',
      SINK_CASE_SENSITIVE: 'true',
      SINK_PREVIEW_MODE: 'false',
    })
  })

  it('prefers SINK_* over legacy prefixes when both are present', () => {
    const vars = resolveRuntimeVars({
      SINK_HOME_URL: 'https://new.example.com',
      NUXT_PUBLIC_HOME_URL: 'https://old.example.com',
      SINK_DATASET: 'sink_v4',
      NUXT_DATASET: 'sink_v3',
    })

    expect(vars).toEqual({
      SINK_HOME_URL: 'https://new.example.com',
      SINK_DATASET: 'sink_v4',
    })
  })
})

describe('server runtime config priority (SINK_* > NUXT_*)', () => {
  it('prefers SINK_* over NUXT_* and falls back to legacy keys when unset or blank', () => {
    const event = {
      context: {
        cloudflare: {
          env: {
            SINK_SITE_TOKEN: 'new-token',
            NUXT_SITE_TOKEN: 'old-token',
            NUXT_PUBLIC_DOMAINS: 'go.example.com',
            SINK_HOME_URL: '',
            NUXT_PUBLIC_HOME_URL: 'https://legacy.example.com',
          },
        },
      },
    } as unknown as H3Event

    const config = getRuntimeConfig(event)
    expect(config.siteToken).toBe('new-token')
    expect(config.public.domains).toBe('go.example.com')
    expect(config.homeURL).toBe('https://legacy.example.com')
  })

  it('prefers non-empty SINK_HOME_URL over legacy NUXT_PUBLIC_HOME_URL', () => {
    const event = {
      context: {
        cloudflare: {
          env: {
            SINK_HOME_URL: 'https://new.example.com',
            NUXT_PUBLIC_HOME_URL: 'https://legacy.example.com',
          },
        },
      },
    } as unknown as H3Event

    const config = getRuntimeConfig(event)
    expect(config.homeURL).toBe('https://new.example.com')
    expect(config.public.homeURL).toBe('https://new.example.com')
  })
})
