import { env, exports } from 'cloudflare:workers'
import type { MockInstance } from 'vite-plus/test'

import { deleteStoredLinks, fetch, fetchWithAuth, postJson, setLinkStoreD1Mode } from './utils'

type CfRequestInit = RequestInit & { cf?: { country?: string } }
type UpstreamHandler = (init: RequestInit | undefined) => Response | Promise<Response>

const createdSlugs: string[] = []
const upstreamHandlers = new Map<string, UpstreamHandler>()
let fetchSpy: MockInstance<typeof globalThis.fetch> | undefined

beforeAll(async () => {
  // The proxy tests below need the instance flag; the contract is opt-in.
  env.NUXT_PUBLIC_LINK_PROXY_ENABLED = 'true'
  await setLinkStoreD1Mode()
})

afterEach(() => {
  Object.assign(env, { NUXT_OUTBOUND_TRUSTED_ORIGINS: '' })
  upstreamHandlers.clear()
  fetchSpy?.mockRestore()
  fetchSpy = undefined
})

afterAll(async () => {
  env.NUXT_PUBLIC_LINK_PROXY_ENABLED = 'false'
  await deleteStoredLinks(createdSlugs)
})

function mockUpstream(handlers: Record<string, UpstreamHandler>) {
  Object.assign(env, {
    NUXT_OUTBOUND_TRUSTED_ORIGINS: Object.keys(handlers)
      .map((host) => `https://${host}`)
      .join(','),
  })
  for (const [host, handler] of Object.entries(handlers)) upstreamHandlers.set(host, handler)

  fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation((input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const handler = upstreamHandlers.get(new URL(url).host)
    if (!handler) return Promise.reject(new Error(`Unexpected outbound request to ${url}`))
    return Promise.resolve(handler(init))
  })
}

function upstreamCalls(host: string) {
  return (fetchSpy?.mock.calls ?? []).filter(([input]: [string | URL | Request, RequestInit?]) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    return new URL(url).host === host
  })
}

function upstreamHeaders(init: RequestInit | undefined): Record<string, string> {
  return Object.fromEntries(new Headers(init?.headers).entries())
}

async function createProxyLink(url: string, extra: Record<string, unknown> = {}): Promise<string> {
  const slug = `proxy-${crypto.randomUUID()}`
  const response = await postJson('/api/link/create', { url, slug, proxy: true, ...extra })
  expect(response.status).toBe(201)
  createdSlugs.push(slug)
  return slug
}

describe('/', () => {
  it('redirects CriOS user agent to apple URL', async () => {
    const slug = `crios-apple-${crypto.randomUUID()}`
    const apple = 'https://apps.apple.com/app/sink-test'

    const createResponse = await postJson('/api/link/create', {
      url: 'https://example.com',
      slug,
      apple,
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)
    const createData = (await createResponse.json()) as { link: { apple?: string } }
    expect(createData.link.apple).toBe(apple)

    const response = await fetch(`/${slug}`, {
      redirect: 'manual',
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/147 Version/11.1.1 Safari/605.1.15',
      },
    })

    expect(response.status).toBe(301)
    expect(response.headers.get('Location')).toBe(apple)
  })

  it('merges request query parameters into a target that already has a query', async () => {
    const slug = `redirect-query-${crypto.randomUUID()}`
    const targetUrl = 'https://example.com/landing?source=original&shared=target'

    const createResponse = await postJson('/api/link/create', {
      url: targetUrl,
      slug,
      redirectWithQuery: true,
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const response = await fetch(`/${slug}?campaign=summer&shared=request`, { redirect: 'manual' })

    expect(response.status).toBe(301)
    expect(response.headers.get('Location')).toBe(
      'https://example.com/landing?source=original&shared=request&campaign=summer',
    )
  })

  it('returns OG HTML to social bots while redirecting regular browsers', async () => {
    const slug = `social-og-${crypto.randomUUID()}`
    const targetUrl = 'https://example.com/social-target'

    const createResponse = await postJson('/api/link/create', {
      url: targetUrl,
      slug,
      title: 'Social preview title',
      description: 'Social preview description',
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const botResponse = await fetch(`/${slug}`, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Twitterbot/1.0' },
    })
    const html = await botResponse.text()
    expect(botResponse.status).toBe(200)
    expect(botResponse.headers.get('Content-Type')).toContain('text/html')
    expect(html).toContain('<meta property="og:title" content="Social preview title">')
    expect(html).toContain('<meta property="og:description" content="Social preview description">')
    expect(html).toContain(`content="1;url=${targetUrl}"`)

    const browserResponse = await fetch(`/${slug}`, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0' },
    })
    expect(browserResponse.status).toBe(301)
    expect(browserResponse.headers.get('Location')).toBe(targetUrl)
  })

  it('redirects to geo URL when cf.country matches', async () => {
    const slug = `geo-cn-${crypto.randomUUID()}`
    const cnUrl = 'https://cn.example.com/landing'

    const createResponse = await postJson('/api/link/create', {
      url: 'https://example.com/default',
      slug,
      geo: { CN: cnUrl },
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const options: CfRequestInit = { redirect: 'manual', cf: { country: 'CN' } }
    const response = await fetch(`/${slug}`, options as RequestInit)

    expect(response.status).toBe(301)
    expect(response.headers.get('Location')).toBe(cnUrl)
  })

  it('redirects to default URL when cf.country does not match', async () => {
    const slug = `geo-default-${crypto.randomUUID()}`
    const defaultUrl = 'https://example.com/default'

    const createResponse = await postJson('/api/link/create', {
      url: defaultUrl,
      slug,
      geo: { CN: 'https://cn.example.com/landing' },
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const options: CfRequestInit = { redirect: 'manual', cf: { country: 'US' } }
    const response = await fetch(`/${slug}`, options as RequestInit)

    expect(response.status).toBe(301)
    expect(response.headers.get('Location')).toBe(defaultUrl)
  })

  it('shows geo URL in unsafe warning', async () => {
    const slug = `unsafe-geo-${crypto.randomUUID()}`
    const cnUrl = 'https://cn.example.com/unsafe'

    const createResponse = await postJson('/api/link/create', {
      url: 'https://example.com/default',
      slug,
      unsafe: true,
      geo: { CN: cnUrl },
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const options: CfRequestInit = { redirect: 'manual', cf: { country: 'CN' } }
    const response = await fetch(`/${slug}`, options as RequestInit)
    const html = await response.text()

    expect(response.status).toBe(200)
    expect(html).toContain(cnUrl)
  })

  it('adds viewport meta to cloaked links for mobile browsers (fixes #301)', async () => {
    const slug = `cloaking-viewport-${crypto.randomUUID()}`
    const targetUrl = 'https://example.com/mobile-target'

    const createResponse = await postJson('/api/link/create', {
      url: targetUrl,
      slug,
      cloaking: true,
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const response = await fetch(`/${slug}`, { redirect: 'manual' })
    const html = await response.text()

    expect(response.status).toBe(200)
    expect(html).toContain('<meta name="viewport" content="width=device-width,initial-scale=1">')
    expect(html).toContain(`<iframe src="${targetUrl}"`)
    expect(html).toContain('allow-top-navigation-by-user-activation')
    expect(html).toContain('allow-downloads')
    expect(html).toContain('allow-modals')
  })

  it('renders the custom favicon with an absolute URL on cloaked links', async () => {
    const slug = `cloaking-favicon-${crypto.randomUUID()}`
    const favicon = `/_assets/images/${slug}/icon.png`

    const createResponse = await postJson('/api/link/create', {
      url: 'https://example.com/favicon-target',
      slug,
      cloaking: true,
      favicon,
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const response = await fetch(`/${slug}`, { redirect: 'manual' })
    const html = await response.text()

    expect(response.status).toBe(200)
    expect(html).toMatch(new RegExp(`<link rel="icon" href="https?://[^/"]+${favicon}">`))
  })

  it('proxies request to destination URL when proxy is enabled', async () => {
    mockUpstream({
      'upstream.test': () =>
        new Response('proxied upstream body', {
          headers: { 'Content-Type': 'text/plain' },
        }),
    })
    const slug = await createProxyLink('https://upstream.test/')

    const response = await fetch(`/${slug}`, { redirect: 'manual' })
    expect(response.status).toBe(200)
    expect(response.headers.get('location')).toBeNull()
    expect(await response.text()).toBe('proxied upstream body')
    expect(upstreamCalls('upstream.test').length).toBe(1)
  })

  it('serves OG HTML to social bots instead of proxying', async () => {
    mockUpstream({
      'og-proxy.test': () => new Response('must not be fetched'),
    })
    const slug = await createProxyLink('https://og-proxy.test/', { title: 'Proxied preview title' })

    const response = await fetch(`/${slug}`, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Twitterbot/1.0' },
    })
    expect(response.status).toBe(200)
    expect(await response.text()).toContain(
      '<meta property="og:title" content="Proxied preview title">',
    )
    expect(upstreamCalls('og-proxy.test').length).toBe(0)
  })

  it('degrades a stored proxy link to a plain redirect while the flag is off', async () => {
    mockUpstream({
      'degraded.test': () => new Response('must not be fetched'),
    })
    const slug = await createProxyLink('https://degraded.test/landing')

    for (const disabled of ['', 'false']) {
      env.NUXT_PUBLIC_LINK_PROXY_ENABLED = disabled
      const response = await fetch(`/${slug}`, { redirect: 'manual' })
      expect(response.status, `NUXT_PUBLIC_LINK_PROXY_ENABLED=${disabled}`).toBe(301)
      expect(response.headers.get('location')).toBe('https://degraded.test/landing')
    }
    env.NUXT_PUBLIC_LINK_PROXY_ENABLED = 'true'
    expect(upstreamCalls('degraded.test').length).toBe(0)
  })

  it('refuses to proxy private or local targets', async () => {
    const blockedTargets = [
      'http://127.0.0.1:9/',
      'http://10.0.0.1/',
      'http://192.168.1.1/',
      'http://169.254.169.254/latest/meta-data',
      'http://localhost/',
      'http://[::1]/',
      'http://[::ffff:127.0.0.1]/',
      'http://[fc00::1]/',
    ]
    mockUpstream({})

    for (const url of blockedTargets) {
      const slug = await createProxyLink(url)
      const response = await fetch(`/${slug}`, { redirect: 'manual' })
      expect(response.status, url).toBe(403)
    }
  })

  it('does not forward credential headers to the proxy target', async () => {
    mockUpstream({
      'headers.test': (init) =>
        new Response(JSON.stringify({ headers: upstreamHeaders(init) }), {
          headers: { 'Content-Type': 'application/json' },
        }),
    })
    const slug = await createProxyLink('https://headers.test/headers')

    const response = await fetch(`/${slug}`, {
      redirect: 'manual',
      headers: {
        Authorization: 'Bearer api-token',
        Cookie: 'session=secret',
        'X-Link-Password': 'link-secret',
        'X-Forwarded-For': '1.2.3.4',
        'X-Real-Ip': '5.6.7.8',
        'CF-Ray': 'abcdef-SJC',
        'X-Custom-Header': 'custom-value',
        'User-Agent': 'SinkProxyTest/1.0',
      },
    })
    expect(response.status).toBe(200)

    const { headers: echoed } = (await response.json()) as { headers: Record<string, string> }
    const echoedNames = Object.keys(echoed)
    // Authorization follows the request; cookie/cf-*/x-link-*/spoofable
    // forwarding headers are dropped and the proxy recomputes its own.
    expect(echoed.authorization).toBe('Bearer api-token')
    expect(echoedNames).not.toContain('cookie')
    expect(echoedNames).not.toContain('x-link-password')
    expect(echoedNames).not.toContain('x-real-ip')
    expect(echoedNames).not.toContain('cf-ray')
    // Without a trusted cf-connecting-ip the client's value is passed through;
    // on Cloudflare it is replaced by the real connecting IP.
    expect(echoed['x-forwarded-for']).toBe('1.2.3.4')
    expect(echoed['x-custom-header']).toBe('custom-value')
    expect(echoed['user-agent']).toBe('SinkProxyTest/1.0')
  })

  it('streams proxied request bodies including binary payloads', async () => {
    const received: { body: Uint8Array; contentType: string | undefined } = {
      body: new Uint8Array(),
      contentType: undefined,
    }
    mockUpstream({
      'echo.test': async (init) => {
        const stream = init?.body as ReadableStream<Uint8Array> | undefined
        if (stream) {
          const chunks: Uint8Array[] = []
          const reader = stream.getReader()
          for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            chunks.push(value)
          }
          const total = chunks.reduce((n, c) => n + c.length, 0)
          const merged = new Uint8Array(total)
          let offset = 0
          for (const chunk of chunks) {
            merged.set(chunk, offset)
            offset += chunk.length
          }
          received.body = merged
        }
        received.contentType = upstreamHeaders(init)['content-type']
        return new Response('ok')
      },
    })
    const slug = await createProxyLink('https://echo.test/upload')

    const payload = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x00, 0xff, 0xfe, 0x00])
    const response = await fetch(`/${slug}`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/octet-stream' },
      body: payload,
    })

    expect(response.status).toBe(200)
    expect([...received.body]).toEqual([...payload])
    expect(received.contentType).toBe('application/octet-stream')
  })

  it('validates redirected destinations and strips cross-origin credentials', async () => {
    mockUpstream({
      'first.test': () => Response.redirect('https://second.test/'),
      'second.test': (init) => Response.json(upstreamHeaders(init)),
    })
    const slug = await createProxyLink('https://first.test/')
    const result = await fetch(`/${slug}`, {
      headers: { Authorization: 'Bearer fixture', 'X-Api-Key': 'fixture' },
    })
    expect(result.status).toBe(200)
    const headers = await result.json()
    expect(headers).not.toHaveProperty('authorization')
    expect(headers).not.toHaveProperty('x-api-key')
    upstreamHandlers.set('first.test', () => Response.redirect('https://untrusted.test/'))
    expect((await fetch(`/${slug}`)).status).toBe(502)
  })

  it('stops after five upstream redirects', async () => {
    mockUpstream({ 'loop.test': () => Response.redirect('https://loop.test/') })
    const slug = await createProxyLink('https://loop.test/')
    expect((await fetch(`/${slug}`)).status).toBe(502)
    expect(upstreamCalls('loop.test')).toHaveLength(6)
  })

  it('supports OPTIONS requests through the proxy', async () => {
    mockUpstream({
      'options.test': () =>
        new Response(null, {
          status: 204,
          headers: { Allow: 'GET, POST, OPTIONS' },
        }),
    })
    const slug = await createProxyLink('https://options.test/resource')

    const response = await fetch(`/${slug}`, { method: 'OPTIONS', redirect: 'manual' })
    expect(response.status).toBe(204)
    expect(response.headers.get('allow')).toBe('GET, POST, OPTIONS')
  })

  it('sandboxes active proxied content alongside the upstream CSP', async () => {
    mockUpstream({
      'sandbox.test': () =>
        new Response('<html><body>served</body></html>', {
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Content-Security-Policy': 'script-src https://upstream.example',
            'Set-Cookie': 'session=evil',
          },
        }),
    })
    const slug = await createProxyLink('https://sandbox.test/page')

    const response = await fetch(`/${slug}`, { redirect: 'manual' })
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('served')

    expect(response.headers.get('content-security-policy')).toBe(
      'script-src https://upstream.example, sandbox',
    )
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    expect(response.headers.get('set-cookie')).toBeNull()
  })

  it('marks every proxied response nosniff and sandboxed', async () => {
    mockUpstream({
      'types.test': () => new Response('<svg/>', { headers: { 'Content-Type': 'image/svg+xml' } }),
      'binary.test': () =>
        new Response(new Uint8Array([1, 2, 3]), {
          headers: { 'Content-Type': 'application/octet-stream' },
        }),
    })
    const svgSlug = await createProxyLink('https://types.test/img.svg')
    const binSlug = await createProxyLink('https://binary.test/file.bin')

    const svgResponse = await fetch(`/${svgSlug}`, { redirect: 'manual' })
    expect(svgResponse.headers.get('content-security-policy')).toBe('sandbox')
    expect(svgResponse.headers.get('x-content-type-options')).toBe('nosniff')

    const binResponse = await fetch(`/${binSlug}`, { redirect: 'manual' })
    expect(binResponse.headers.get('content-security-policy')).toBe('sandbox')
    expect(binResponse.headers.get('x-content-type-options')).toBe('nosniff')
    expect(binResponse.headers.get('content-type')).toBe('application/octet-stream')
  })

  it('prefers device redirect over geo redirect', async () => {
    const slug = `device-over-geo-${crypto.randomUUID()}`
    const apple = 'https://apps.apple.com/app/sink-test-priority'

    const createResponse = await postJson('/api/link/create', {
      url: 'https://example.com/default',
      slug,
      apple,
      geo: { CN: 'https://cn.example.com/landing' },
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const options: CfRequestInit = {
      redirect: 'manual',
      cf: { country: 'CN' },
      headers: {
        'User-Agent':
          'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/147 Version/11.1.1 Mobile/15E148 Safari/604.1',
      },
    }
    const response = await fetch(`/${slug}`, options as RequestInit)

    expect(response.status).toBe(301)
    expect(response.headers.get('Location')).toBe(apple)
  })
})

describe('password protected redirect', { concurrent: false }, () => {
  it('shows password page without password, rejects wrong password, and redirects with correct password', async () => {
    const password = 'redirect-secret123'
    const payload = {
      url: 'https://example.com/redirect-target',
      slug: `redirect-password-${crypto.randomUUID()}`,
      password,
    }

    const createResponse = await postJson('/api/link/create', payload)
    expect(createResponse.status).toBe(201)
    createdSlugs.push(payload.slug)

    const passwordPageResponse = await fetch(`/${payload.slug}`, { redirect: 'manual' })
    expect(passwordPageResponse.status).toBe(200)
    expect(await passwordPageResponse.text()).toContain('Password Required')

    const wrongPasswordResponse = await fetch(`/${payload.slug}`, {
      redirect: 'manual',
      headers: { 'x-link-password': 'wrong-password' },
    })
    expect(wrongPasswordResponse.status).toBe(403)

    const correctPasswordResponse = await fetch(`/${payload.slug}`, {
      redirect: 'manual',
      headers: { 'x-link-password': password },
    })
    expect(correctPasswordResponse.status).toBeGreaterThanOrEqual(300)
    expect(correctPasswordResponse.status).toBeLessThan(400)
    expect(correctPasswordResponse.headers.get('location')).toBe(payload.url)
  })

  it('carries a valid password through unsafe confirmation and redirects after confirmation', async () => {
    const slug = `password-unsafe-${crypto.randomUUID()}`
    const password = 'unsafe-secret123'
    const targetUrl = 'https://example.com/confirmed-target'
    const createResponse = await postJson('/api/link/create', {
      url: targetUrl,
      slug,
      password,
      unsafe: true,
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const passwordResponse = await fetch(`/${slug}`, { redirect: 'manual' })
    expect(passwordResponse.status).toBe(200)
    expect(await passwordResponse.text()).toContain('Password Required')

    const warningResponse = await fetch(`/${slug}`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password }),
    })
    const warningHtml = await warningResponse.text()
    expect(warningResponse.status).toBe(200)
    expect(warningHtml).toContain('Potentially Unsafe Link')
    expect(warningHtml).toContain(`<input type="hidden" name="password" value="${password}">`)
    expect(warningHtml).toContain('<input type="hidden" name="confirm" value="true">')

    const confirmedResponse = await fetch(`/${slug}`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password, confirm: 'true' }),
    })
    expect(confirmedResponse.status).toBe(301)
    expect(confirmedResponse.headers.get('Location')).toBe(targetUrl)
  })
})

describe('proxied link gates', { concurrent: false }, () => {
  it('replays a confirmed password form as a bodyless GET so the password never reaches upstream', async () => {
    const seen = { method: '', hasBody: false }
    mockUpstream({
      'gated.test': (init) => {
        seen.method = init?.method ?? ''
        seen.hasBody = init?.body != null
        return new Response('secret content')
      },
    })
    const password = 'proxy-secret123'
    const slug = await createProxyLink('https://gated.test/data', { password })

    const passwordPage = await fetch(`/${slug}`, { redirect: 'manual' })
    expect(passwordPage.status).toBe(200)
    expect(await passwordPage.text()).toContain('Password Required')
    expect(upstreamCalls('gated.test').length).toBe(0)

    const formResponse = await fetch(`/${slug}`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ password }),
    })
    expect(formResponse.status).toBe(200)
    expect(await formResponse.text()).toBe('secret content')
    expect(formResponse.headers.get('cache-control')).toBe('private, no-store')
    expect(upstreamCalls('gated.test').length).toBe(1)
    expect(seen.method).toBe('GET')
    expect(seen.hasBody).toBe(false)
  })

  it('proxies an unsafe link after the confirm form POST, as a bodyless GET', async () => {
    const seen = { method: '', hasBody: false }
    mockUpstream({
      'cached.test': (init) => {
        seen.method = init?.method ?? ''
        seen.hasBody = init?.body != null
        return new Response('<html>gated html</html>', {
          headers: {
            'Content-Type': 'text/html',
            'Cache-Control': 'public, max-age=3600',
            ETag: '"abc"',
          },
        })
      },
    })
    const slug = await createProxyLink('https://cached.test/', { unsafe: true })

    const warning = await fetch(`/${slug}`, { redirect: 'manual' })
    expect(warning.status).toBe(200)
    expect(await warning.text()).toContain('Potentially Unsafe Link')
    expect(upstreamCalls('cached.test').length).toBe(0)

    const confirmed = await fetch(`/${slug}`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ confirm: 'true' }),
    })
    expect(confirmed.status).toBe(200)
    expect(await confirmed.text()).toContain('gated html')
    expect(confirmed.headers.get('cache-control')).toBe('private, no-store')
    expect(confirmed.headers.get('etag')).toBe('"abc"')
    expect(confirmed.headers.get('content-security-policy')).toBe('sandbox')
    expect(seen.method).toBe('GET')
    expect(seen.hasBody).toBe(false)
  })

  it('still honors x-link-password header authentication on proxied links', async () => {
    mockUpstream({
      'api.test': () => new Response('api response'),
    })
    const password = 'api-secret123'
    const slug = await createProxyLink('https://api.test/data', { password })

    const denied = await fetch(`/${slug}`, {
      redirect: 'manual',
      headers: { 'x-link-password': 'wrong' },
    })
    expect(denied.status).toBe(403)

    const allowed = await fetch(`/${slug}`, {
      redirect: 'manual',
      headers: { 'x-link-password': password },
    })
    expect(allowed.status).toBe(200)
    expect(await allowed.text()).toBe('api response')
    expect(allowed.headers.get('cache-control')).toBe('private, no-store')
  })

  it('streams POST bodies upstream when header credentials are provided', async () => {
    const received: { body: Uint8Array } = { body: new Uint8Array() }
    mockUpstream({
      'poststream.test': async (init) => {
        const stream = init?.body as ReadableStream<Uint8Array> | undefined
        if (stream) {
          const reader = stream.getReader()
          const chunks: Uint8Array[] = []
          for (;;) {
            const { done, value } = await reader.read()
            if (done) break
            chunks.push(value)
          }
          const merged = new Uint8Array(chunks.reduce((n, c) => n + c.length, 0))
          let offset = 0
          for (const chunk of chunks) {
            merged.set(chunk, offset)
            offset += chunk.length
          }
          received.body = merged
        }
        return new Response('posted')
      },
    })
    const password = 'post-secret123'
    const slug = await createProxyLink('https://poststream.test/api', { password, unsafe: true })

    // Header credentials take precedence: the JSON body is forwarded, not
    // consumed by the gate.
    const payload = JSON.stringify({ data: 'value' })
    const response = await fetch(`/${slug}`, {
      method: 'POST',
      redirect: 'manual',
      headers: {
        'Content-Type': 'application/json',
        'x-link-password': password,
        'x-link-confirm': 'true',
      },
      body: payload,
    })
    expect(response.status).toBe(200)
    expect(await response.text()).toBe('posted')
    expect(new TextDecoder().decode(received.body)).toBe(payload)
  })

  it('answers POSTs without credentials with the password page, not the upstream', async () => {
    mockUpstream({
      'denied.test': () => new Response('never reached'),
    })
    const password = 'denied-secret123'
    const slug = await createProxyLink('https://denied.test/api', { password })

    const response = await fetch(`/${slug}`, {
      method: 'POST',
      redirect: 'manual',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ unauthenticated: true }),
    })
    expect(response.status).toBe(200)
    expect(await response.text()).toContain('Password Required')
    expect(upstreamCalls('denied.test').length).toBe(0)
  })
})

it('renders the robot page for missing short links in browsers', async () => {
  const response = await fetch(`/missing-${crypto.randomUUID()}`, {
    headers: { accept: 'text/html' },
  })
  expect(response.status).toBe(404)
  expect(await response.text()).toContain('alt="404"')
})

describe('not found redirect', { concurrent: false }, () => {
  const notFoundRedirect = 'https://example.com/not-found'
  let previous: string | undefined

  beforeAll(() => {
    previous = env.NUXT_NOT_FOUND_REDIRECT
    env.NUXT_NOT_FOUND_REDIRECT = notFoundRedirect
  })

  afterAll(() => {
    env.NUXT_NOT_FOUND_REDIRECT = previous ?? ''
  })

  it('redirects an unknown slug', async () => {
    const response = await fetch(`/missing-${crypto.randomUUID()}`, { redirect: 'manual' })
    expect(response.status).toBe(302)
    expect(response.headers.get('Location')).toBe(notFoundRedirect)
  })

  it.each(['!', '%C3%A4', 'caf%C3%A9', 'hello!world'])(
    'redirects a path that can never be a slug: /%s',
    async (slug) => {
      const response = await fetch(`/${slug}`, { redirect: 'manual' })
      expect(response.status).toBe(302)
      expect(response.headers.get('Location')).toBe(notFoundRedirect)
    },
  )

  it.each(['/favicon.ico', '/robots.txt', '/dashboard'])('leaves %s to the app', async (path) => {
    const response = await fetch(path, { redirect: 'manual' })
    expect(response.headers.get('Location')).not.toBe(notFoundRedirect)
  })
})

describe('global redirect with query', { concurrent: false }, () => {
  const createdSlugs: string[] = []
  let previous: string | undefined

  beforeAll(async () => {
    await setLinkStoreD1Mode()
    previous = env.NUXT_REDIRECT_WITH_QUERY
    env.NUXT_REDIRECT_WITH_QUERY = 'true'
  })

  afterAll(async () => {
    env.NUXT_REDIRECT_WITH_QUERY = previous ?? ''
    await deleteStoredLinks(createdSlugs)
  })

  it('follows the global setting when omitted and respects an explicit false override', async () => {
    const slug = `global-query-${crypto.randomUUID()}`
    const targetUrl = 'https://example.com/landing'

    const createResponse = await postJson('/api/link/create', { url: targetUrl, slug })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const inherited = await fetch(`/${slug}?ref=global`, { redirect: 'manual' })
    expect(inherited.status).toBe(301)
    expect(inherited.headers.get('Location')).toBe('https://example.com/landing?ref=global')

    const disableResponse = await fetchWithAuth('/api/link/edit', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: targetUrl, slug, redirectWithQuery: false }),
    })
    expect(disableResponse.status).toBe(201)

    const disabled = await fetch(`/${slug}?ref=global`, { redirect: 'manual' })
    expect(disabled.status).toBe(301)
    expect(disabled.headers.get('Location')).toBe(targetUrl)

    const resetResponse = await fetchWithAuth('/api/link/edit', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url: targetUrl, slug }),
    })
    expect(resetResponse.status).toBe(201)

    const restored = await fetch(`/${slug}?ref=global`, { redirect: 'manual' })
    expect(restored.status).toBe(301)
    expect(restored.headers.get('Location')).toBe('https://example.com/landing?ref=global')
  })
})

describe('multi-domain redirect matching', { concurrent: false }, () => {
  const createdSlugs: string[] = []

  beforeAll(async () => {
    await setLinkStoreD1Mode()
  })

  afterAll(async () => {
    await deleteStoredLinks(createdSlugs)
  })

  it('serves domain-scoped links only on their assigned host and serves domainless links on any host', async () => {
    const scopedSlug = `domain-scoped-${crypto.randomUUID().slice(0, 8)}`
    const sharedSlug = `domain-shared-${crypto.randomUUID().slice(0, 8)}`

    const createScoped = await postJson('/api/link/create', {
      url: 'https://example.com/scoped',
      slug: scopedSlug,
      domain: 'go.example.com',
      password: 'secret',
    })
    expect(createScoped.status).toBe(201)
    createdSlugs.push(scopedSlug)

    const createShared = await postJson('/api/link/create', {
      url: 'https://example.com/shared',
      slug: sharedSlug,
    })
    expect(createShared.status).toBe(201)
    createdSlugs.push(sharedSlug)

    // Matching host (case-insensitive) reaches the link (password gate here).
    const matched = await exports.default!.fetch(
      new Request(`https://GO.EXAMPLE.COM/${scopedSlug}`, {
        redirect: 'manual',
        headers: { 'x-link-password': 'secret' },
      }),
    )
    expect(matched.status).toBe(301)
    expect(matched.headers.get('Location')).toBe('https://example.com/scoped')

    // Mismatched host returns 404 without exposing password protection.
    const mismatched = await exports.default!.fetch(
      new Request(`https://other.example.com/${scopedSlug}`, {
        redirect: 'manual',
      }),
    )
    expect(mismatched.status).toBe(404)

    // Domainless link works on any host.
    for (const host of ['go.example.com', 'other.example.com']) {
      const response = await exports.default!.fetch(
        new Request(`https://${host}/${sharedSlug}`, {
          redirect: 'manual',
        }),
      )
      expect(response.status).toBe(301)
      expect(response.headers.get('Location')).toBe('https://example.com/shared')
    }
  })
})

describe('disable social OpenGraph previews', { concurrent: false }, () => {
  const createdSlugs: string[] = []
  let previousDisableOg: string | undefined

  beforeAll(async () => {
    await setLinkStoreD1Mode()
    previousDisableOg = env.NUXT_DISABLE_OG
    env.NUXT_DISABLE_OG = 'false'
  })

  afterAll(async () => {
    env.NUXT_DISABLE_OG = previousDisableOg ?? ''
    await deleteStoredLinks(createdSlugs)
  })

  it('suppresses OG previews for social bots when disabled per link while still redirecting browsers', async () => {
    const slug = `disable-og-link-${crypto.randomUUID().slice(0, 8)}`
    const targetUrl = 'https://example.com/secret-preview'

    const createResponse = await postJson('/api/link/create', {
      url: targetUrl,
      slug,
      title: 'Hidden Title',
      image: '/_assets/images/test/preview.png',
      disableOg: true,
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const botResponse = await fetch(`/${slug}`, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Twitterbot/1.0' },
    })
    expect(botResponse.status).toBe(200)
    expect(botResponse.headers.get('X-Robots-Tag')).toBe('noindex, nofollow')
    const botHtml = await botResponse.text()
    expect(botHtml).toContain('noindex, nofollow')
    expect(botHtml).not.toContain('og:image')
    expect(botHtml).not.toContain('og:title')
    expect(botHtml).not.toContain('Hidden Title')
    expect(botHtml).not.toContain(targetUrl)

    const browserResponse = await fetch(`/${slug}`, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0' },
    })
    expect(browserResponse.status).toBe(301)
    expect(browserResponse.headers.get('Location')).toBe(targetUrl)
  })

  it('omits OG meta tags on cloaked pages when disableOg is active', async () => {
    const slug = `disable-og-cloak-${crypto.randomUUID().slice(0, 8)}`
    const createResponse = await postJson('/api/link/create', {
      url: 'https://example.com/cloaked',
      slug,
      title: 'Cloak Title',
      image: '/_assets/images/test/cloak.png',
      cloaking: true,
      disableOg: true,
    })
    expect(createResponse.status).toBe(201)
    createdSlugs.push(slug)

    const response = await fetch(`/${slug}`, {
      redirect: 'manual',
      headers: { 'User-Agent': 'Mozilla/5.0' },
    })
    expect(response.status).toBe(200)
    const html = await response.text()
    expect(html).toContain('<iframe')
    expect(html).not.toContain('og:image')
    expect(html).not.toContain('twitter:image')
    expect(html).toContain('noindex, nofollow')
  })

  it('follows global NUXT_DISABLE_OG when unset and allows per-link override to re-enable previews', async () => {
    env.NUXT_DISABLE_OG = 'true'
    try {
      const slug = `disable-og-global-${crypto.randomUUID().slice(0, 8)}`
      const targetUrl = 'https://example.com/global-og'

      const createResponse = await postJson('/api/link/create', {
        url: targetUrl,
        slug,
        title: 'Global Test Title',
        image: '/_assets/images/test/global.png',
      })
      expect(createResponse.status).toBe(201)
      createdSlugs.push(slug)

      // Follows global NUXT_DISABLE_OG=true.
      const blocked = await fetch(`/${slug}`, {
        redirect: 'manual',
        headers: { 'User-Agent': 'TelegramBot (like TwitterBot)' },
      })
      expect(blocked.status).toBe(200)
      const blockedHtml = await blocked.text()
      expect(blockedHtml).not.toContain('og:image')
      expect(blockedHtml).not.toContain('Global Test Title')

      // Explicit per-link disableOg: false overrides global setting and re-enables OG preview.
      const allowResponse = await fetchWithAuth('/api/link/edit', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          slug,
          title: 'Global Test Title',
          image: '/_assets/images/test/global.png',
          disableOg: false,
        }),
      })
      expect(allowResponse.status).toBe(201)

      const allowed = await fetch(`/${slug}`, {
        redirect: 'manual',
        headers: { 'User-Agent': 'TelegramBot (like TwitterBot)' },
      })
      expect(allowed.status).toBe(200)
      const allowedHtml = await allowed.text()
      expect(allowedHtml).toContain('og:image')
      expect(allowedHtml).toContain('Global Test Title')

      // Omitting disableOg on edit resets it to follow the global setting again.
      const resetResponse = await fetchWithAuth('/api/link/edit', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          url: targetUrl,
          slug,
          title: 'Global Test Title',
          image: '/_assets/images/test/global.png',
        }),
      })
      expect(resetResponse.status).toBe(201)

      const blockedAgain = await fetch(`/${slug}`, {
        redirect: 'manual',
        headers: { 'User-Agent': 'TelegramBot (like TwitterBot)' },
      })
      expect(blockedAgain.status).toBe(200)
      expect(await blockedAgain.text()).not.toContain('og:image')
    } finally {
      env.NUXT_DISABLE_OG = 'false'
    }
  })
})
