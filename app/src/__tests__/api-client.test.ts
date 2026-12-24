import { afterEach, describe, expect, it, vi } from 'vitest'

import { SinkAPI } from '@/lib/api/client'
import { toSafeInt } from '@/lib/api/parsers'
import { APIError } from '@/lib/api/types'

import { parseRetryAfterSeconds } from '../../../shared/utils/rate-limit'

function jsonResponse(body: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...headers },
  })
}

describe('SinkAPI client', () => {
  afterEach(() => {
    vi.useRealTimers()
  })
  it('keeps all server-ranked rows for percentages before the UI truncates the list', async () => {
    const data = Array.from({ length: 12 }, (_, i) => ({ name: String(i), count: 12 - i }))
    const api = new SinkAPI('https://sink.test', 'test-only', {
      fetchImpl: async (input) => {
        expect(
          new URL(input instanceof Request ? input.url : input).searchParams.has('limit'),
        ).toBe(false)
        return jsonResponse({ data })
      },
    })
    expect(await api.metrics({ type: 'country', startAt: 100, endAt: 200 })).toEqual(data)
  })

  it('coalesces identical concurrent GET requests into one network call', async () => {
    let calls = 0
    const fetchMock = vi.fn(async () => {
      calls += 1
      await new Promise((r) => setTimeout(r, 10))
      return jsonResponse({
        links: [{ id: '1', url: 'https://sink.cool', slug: 's' }],
        list_complete: true,
      })
    })

    const api = new SinkAPI('https://sink.cool', 'tok_12345678', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    const [a, b, c] = await Promise.all([
      api.listLinks({ status: 'active' }),
      api.listLinks({ status: 'active' }),
      api.listLinks({ status: 'active' }),
    ])

    expect(calls).toBe(1)
    expect(a.links[0].slug).toBe('s')
    expect(b.links).toEqual(a.links)
    expect(c.links).toEqual(a.links)
  })

  it('retries HTTP 429 once respecting Retry-After', async () => {
    vi.useFakeTimers()
    const sleepCalls: number[] = []
    let attempt = 0
    const fetchMock = vi.fn(async () => {
      attempt += 1
      if (attempt === 1) {
        return jsonResponse({ message: 'Too many requests' }, 429, {
          'Retry-After': '2',
        })
      }
      return jsonResponse({
        name: 'My Sink',
        userEmail: 'root@sink.cool',
        isAdmin: true,
      })
    })

    const api = new SinkAPI('https://sink.cool', 'tok_12345678', {
      fetchImpl: fetchMock as unknown as typeof fetch,
      sleepImpl: async (ms) => {
        sleepCalls.push(ms)
        vi.advanceTimersByTime(ms)
      },
    })

    const info = await api.verify()
    expect(info.userEmail).toBe('root@sink.cool')
    expect(info.name).toBe('My Sink')
    expect(info.isAdmin).toBe(true)
    expect(attempt).toBe(2)
    expect(sleepCalls).toEqual([2000])
  })

  it('does not replay a throttled write or issue other calls during its cooldown', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({}, 429, { 'Retry-After': '120' }))
    const api = new SinkAPI('https://sink.cool', 'tok', { fetchImpl })
    await expect(api.deleteLink('first')).rejects.toMatchObject({ statusCode: 429 })
    await expect(api.listLinks()).rejects.toMatchObject({ statusCode: 429 })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('allows only one retry when several reads are throttled at once', async () => {
    const fetchImpl = vi.fn(async () => jsonResponse({}, 429, { 'Retry-After': '2' }))
    vi.useFakeTimers()
    const sleepImpl = vi.fn(async (ms: number) => {
      await vi.advanceTimersByTimeAsync(ms)
    })
    const api = new SinkAPI('https://sink.cool', 'tok', { fetchImpl, sleepImpl })
    await Promise.allSettled([api.counters(), api.listLinks(), api.verify()])
    expect(sleepImpl).toHaveBeenCalledTimes(1)
    expect(fetchImpl).toHaveBeenCalledTimes(4)
  })

  it('treats native network failures after cancellation as an abort', async () => {
    const controller = new AbortController()
    const api = new SinkAPI('https://sink.cool', 'tok', {
      fetchImpl: async () => {
        controller.abort()
        throw new TypeError('Network request failed')
      },
    })
    await expect(api.listLinks({ signal: controller.signal })).rejects.toMatchObject({
      name: 'AbortError',
    })
  })

  it('maps 401, create 409, edit 409 conflict, 423, and detailed validation messages', async () => {
    const makeClient = (status: number, body: unknown = { statusMessage: 'err' }) =>
      new SinkAPI('https://sink.cool', 'tok_12345678', {
        fetchImpl: vi.fn(async () => jsonResponse(body, status)) as unknown as typeof fetch,
      })

    await expect(makeClient(401).verify()).rejects.toMatchObject({
      code: 'unauthorized',
    })
    await expect(
      makeClient(409).createLink({ url: 'https://sink.cool', slug: 'dup' }),
    ).rejects.toMatchObject({ code: 'slugTaken' })
    await expect(
      makeClient(409, { statusText: 'Link was modified or replaced' }).editLink({
        url: 'https://sink.cool',
        slug: 'dup',
      }),
    ).rejects.toMatchObject({
      code: 'conflict',
      message: 'Link was modified or replaced',
    })
    await expect(
      makeClient(400, {
        statusMessage: 'Validation Error',
        message: 'expiration: expiration must be greater than current time',
      }).editLink({ url: 'https://sink.cool', slug: 'old' }),
    ).rejects.toMatchObject({
      code: 'httpStatus',
      message: 'expiration: expiration must be greater than current time',
    })
    await expect(makeClient(423).listLinks()).rejects.toMatchObject({
      code: 'storageNotReady',
    })
  })

  it('reads /api/config, preserves empty UTM filters, and detects HTML responses', async () => {
    const toUrlString = (input: string | URL | Request) =>
      typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const urls: string[] = []
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const s = toUrlString(url)
      urls.push(s)
      if (s.includes('api/config')) {
        return jsonResponse({
          previewMode: false,
          slugDefaultLength: 8,
          maxUrlLength: 20000,
          domains: 'go.sink.cool, s.sink.cool',
          linkProxyEnabled: true,
        })
      }
      if (s.includes('api/stats/counters')) {
        return jsonResponse({ data: [{ visits: 3, visitors: 2, referers: 1 }] })
      }
      return new Response('<!DOCTYPE html><html><body>Login</body></html>', {
        status: 200,
        headers: { 'Content-Type': 'text/html' },
      })
    })

    const api = new SinkAPI('https://sink.cool', 'tok_12345678', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    const cfg = await api.publicConfig()
    expect(cfg).toEqual({
      previewMode: false,
      slugDefaultLength: 8,
      maxUrlLength: 20000,
      domains: ['go.sink.cool', 's.sink.cool'],
      linkProxyEnabled: true,
    })

    await api.counters({
      filters: { utm_source: '', referer: '' },
    })
    const counterUrl = new URL(urls.find((u) => u.includes('api/stats/counters'))!)
    expect(counterUrl.searchParams.has('utm_source')).toBe(true)
    expect(counterUrl.searchParams.get('utm_source')).toBe('')
    expect(counterUrl.searchParams.has('referer')).toBe(false)

    await expect(api.verify()).rejects.toMatchObject({
      code: 'decoding',
      message: expect.stringContaining('HTML instead of JSON'),
    })
    await expect(
      api.uploadImage({
        uri: 'file:///tmp/cover.png',
        fileName: 'cover.png',
        mimeType: 'image/png',
        slug: 'docs',
      }),
    ).rejects.toMatchObject({
      code: 'decoding',
      message: expect.stringContaining('HTML instead of JSON'),
    })
  })

  it('coerces stringified Analytics Engine numbers and gracefully handles 404 optional routes', async () => {
    const fetchMock = vi.fn(async (url: string | URL | Request) => {
      const s = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url
      if (s.includes('api/stats/counters')) {
        return jsonResponse({
          data: [{ visits: '42', visitors: '17', referers: 3 }],
        })
      }
      if (
        s.includes('api/stats/heatmap') ||
        s.includes('api/logs/events') ||
        s.includes('api/link/tags')
      ) {
        return jsonResponse({ message: 'Not Found' }, 404)
      }
      return jsonResponse({})
    })

    const api = new SinkAPI('https://sink.cool', 'tok_12345678', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    const rows = await api.counters()
    expect(rows).toEqual([{ id: undefined, visits: 42, visitors: 17, referers: 3 }])

    expect(await api.heatmap({ startAt: 1000, endAt: 2000 })).toBeNull()
    expect(await api.logEvents({ startAt: 1000, endAt: 2000 })).toBeNull()
    expect(await api.listTags()).toEqual([])
  })

  it('supports server search, query, tags, og-ai, live events, and deleteAssets', async () => {
    const calls: { url: string; method?: string; body?: string }[] = []
    const fetchMock = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const s = typeof url === 'string' ? url : url instanceof URL ? url.href : url.url
      calls.push({
        url: s,
        method: init?.method,
        body: typeof init?.body === 'string' ? init.body : undefined,
      })
      if (s.includes('api/link/search')) {
        return jsonResponse([
          {
            id: 'lnk_1',
            slug: 'docs',
            url: 'https://sink.cool/docs',
            geo: { us: 'https://us.sink.cool' },
            proxy: true,
          },
        ])
      }
      if (s.includes('api/link/query')) {
        return jsonResponse({
          id: 'lnk_1',
          slug: 'docs',
          url: 'https://sink.cool/docs',
        })
      }
      if (s.includes('api/link/tags')) {
        return jsonResponse([
          { name: 'work', count: 2 },
          { name: 'blog', count: 8 },
        ])
      }
      if (s.includes('api/link/og-ai')) {
        return jsonResponse({
          title: 'Sink Docs',
          description: 'Self-hosted short link manager',
        })
      }
      if (s.includes('api/logs/events')) {
        return jsonResponse([
          { id: 'e1', timestamp: 100, slug: 'a', country: 'US' },
          { id: 'e2', timestamp: 200, slug: 'b', country: 'JP' },
        ])
      }
      return jsonResponse({})
    })

    const api = new SinkAPI('https://sink.cool', 'tok_12345678', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    const searched = await api.searchLinks({ q: 'docs', tag: 'blog' })
    expect(searched).toHaveLength(1)
    expect(searched[0].geo).toEqual({ US: 'https://us.sink.cool' })
    expect(searched[0].proxy).toBe(true)

    const queried = await api.queryLink('docs')
    expect(queried.slug).toBe('docs')

    const tags = await api.listTags()
    expect(tags.map((t) => t.name)).toEqual(['blog', 'work'])

    const og = await api.ogAi('https://sink.cool')
    expect(og).toEqual({
      title: 'Sink Docs',
      description: 'Self-hosted short link manager',
    })

    const events = await api.logEvents({ limit: 10 })
    expect(events?.map((e) => e.id)).toEqual(['e2', 'e1'])

    await api.deleteLink('docs', { deleteAssets: true })
    const delCall = calls.find((c) => c.url.includes('api/link/delete'))
    expect(delCall?.body).toBe(JSON.stringify({ slug: 'docs', deleteAssets: true }))
  })

  it('parses lightweight /api/link/search items without id fields (Sink & Slite)', async () => {
    const fetchMock = vi.fn(async () =>
      jsonResponse([
        {
          slug: 'promo',
          url: 'https://sink.cool/promo',
          domain: 'go.sink.cool',
          comment: 'Launch post',
          tags: ['marketing'],
        },
        {
          slug: 'plain',
          url: 'https://example.com',
          tags: [],
        },
      ]),
    )

    const api = new SinkAPI('https://sink.cool', 'tok_12345678', {
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    const results = await api.searchLinks({ q: 'promo' })
    expect(results).toHaveLength(2)
    expect(results[0]).toMatchObject({
      id: 'slug:promo',
      slug: 'promo',
      url: 'https://sink.cool/promo',
      domain: 'go.sink.cool',
      comment: 'Launch post',
      tags: ['marketing'],
    })
    expect(results[1]).toMatchObject({
      id: 'slug:plain',
      slug: 'plain',
      url: 'https://example.com',
      tags: [],
    })
  })

  it('preserves long Retry-After windows and parses safe integers', () => {
    expect(parseRetryAfterSeconds('0.1')).toBe(0.5)
    expect(parseRetryAfterSeconds('120')).toBe(120)
    expect(parseRetryAfterSeconds(null)).toBe(1)
    expect(toSafeInt(' 99 ')).toBe(99)
    expect(toSafeInt('bad')).toBe(0)
    expect(new APIError('transport').inAppMessage).toContain("Can't reach your instance")
  })

  it('injects Cloudflare Access Service Token headers and supports Access-only auth', async () => {
    const seenHeaders: Record<string, string>[] = []
    const fetchMock = vi.fn(async (_url: string | URL | Request, init?: RequestInit) => {
      seenHeaders.push((init?.headers as Record<string, string>) ?? {})
      return jsonResponse({
        name: 'Team Sink',
        authMethod: 'access-service',
        userEmail: 'root@sink.cool',
        isAdmin: true,
      })
    })

    const api = new SinkAPI('https://sink.cool', '', {
      cfAccessClientId: 'cid.access',
      cfAccessClientSecret: 'csecret',
      fetchImpl: fetchMock as unknown as typeof fetch,
    })

    const info = await api.verify()
    expect(info.authMethod).toBe('access-service')
    expect(seenHeaders[0]['CF-Access-Client-Id']).toBe('cid.access')
    expect(seenHeaders[0]['CF-Access-Client-Secret']).toBe('csecret')
    expect(seenHeaders[0].Authorization).toBeUndefined()
  })
})
