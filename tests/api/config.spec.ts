import { env } from 'cloudflare:workers'

import { fetch } from '../utils'

afterEach(() => {
  delete env.SINK_PREVIEW_MODE
  delete env.SINK_HOME_URL
  delete env.SINK_DOMAINS
  delete env.SINK_LINK_PROXY_ENABLED
  env.NUXT_PUBLIC_HOME_URL = ''
  env.NUXT_PUBLIC_LINK_PROXY_ENABLED = 'false'
})

describe('GET /api/config', () => {
  it('returns public runtime config without authentication and prefers SINK_* over NUXT_*', async () => {
    env.NUXT_PUBLIC_HOME_URL = 'https://legacy.example.com'
    env.SINK_HOME_URL = 'https://sink.example.com'
    env.SINK_DOMAINS = 'go.example.com, s.example.org'
    env.SINK_LINK_PROXY_ENABLED = 'true'

    const res = await fetch('/api/config')
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')

    const body = (await res.json()) as Record<string, unknown>
    expect(body).toMatchObject({
      homeURL: 'https://sink.example.com',
      domains: 'go.example.com, s.example.org',
      linkProxyEnabled: true,
    })
    expect(body).not.toHaveProperty('siteToken')
    expect(body).not.toHaveProperty('webhookSecret')
  })

  it('redirects / when SINK_HOME_URL is set', async () => {
    env.SINK_HOME_URL = 'https://sink-home.example.com'
    const res = await fetch('/', { redirect: 'manual' })
    expect(res.status).toBe(302)
    expect(res.headers.get('location')).toBe('https://sink-home.example.com')
  })
})
