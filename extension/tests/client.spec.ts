import { afterEach, describe, expect, it, vi } from 'vite-plus/test'

import {
  createLink,
  formatSinkError,
  getLinkCounters,
  listTags,
  searchLinksByExactUrl,
  SinkApiError,
  verifyInstance,
} from '~/lib/client'
import { translate } from '~/lib/i18n'

const profile = {
  origin: 'https://sink.example',
  siteToken: 'super-secret-token',
}

function toUrlString(input: string | URL | Request): string {
  return typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('Sink API client', () => {
  it('verifies credentials with Bearer auth and merges public runtime config', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
      const url = toUrlString(input)
      if (url.endsWith('/api/verify')) {
        return new Response(
          JSON.stringify({
            name: 'Sink',
            url: 'https://sink.cool',
            authMethod: 'site-token',
            userID: 'root',
            userEmail: 'root@sink.example',
            accessEnabled: false,
            isAdmin: true,
            disableOg: false,
            redirectWithQuery: false,
          }),
          { status: 200, headers: { 'content-type': 'application/json' } },
        )
      }
      return new Response(JSON.stringify({ domains: 'go.example.com', slugDefaultLength: 8 }), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      })
    })

    const result = await verifyInstance({
      ...profile,
      cfAccessClientId: 'client',
      cfAccessClientSecret: 'secret',
    })
    expect(result.verify.userEmail).toBe('root@sink.example')
    expect(result.config.domains).toBe('go.example.com')
    expect(result.config.slugDefaultLength).toBe(8)

    const verifyCall = fetchMock.mock.calls.find(([url]) =>
      toUrlString(url).endsWith('/api/verify'),
    )
    const configCall = fetchMock.mock.calls.find(([url]) =>
      toUrlString(url).endsWith('/api/config'),
    )
    expect(new Headers(configCall?.[1]?.headers).has('authorization')).toBe(false)
    for (const call of [verifyCall, configCall]) {
      const headers = new Headers(call?.[1]?.headers)
      expect(headers.get('CF-Access-Client-Id')).toBe('client')
      expect(headers.get('CF-Access-Client-Secret')).toBe('secret')
    }
    expect(verifyCall?.[1]?.credentials).toBe('omit')
    expect(new Headers(verifyCall?.[1]?.headers).get('authorization')).toBe(
      `Bearer ${profile.siteToken}`,
    )
  })

  it('posts exact URL search in the request body instead of the query string', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify([{ slug: 'docs', url: 'https://docs.sink.cool' }]), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )

    const matches = await searchLinksByExactUrl(profile, 'https://docs.sink.cool?token=abc', 3)
    expect(matches).toHaveLength(1)
    expect(matches[0]?.slug).toBe('docs')

    const [calledUrl, init] = fetchMock.mock.calls[0]!
    expect(toUrlString(calledUrl)).toBe('https://sink.example/api/link/search')
    expect(init?.method).toBe('POST')
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '')).toEqual({
      url: 'https://docs.sink.cool?token=abc',
      limit: 3,
    })
  })

  it('maps HTTP 409 conflicts and 401 failures into typed SinkApiError codes', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ statusMessage: 'Slug already exists' }), {
        status: 409,
        headers: { 'content-type': 'application/json' },
      }),
    )

    await expect(
      createLink(profile, { url: 'https://example.com', slug: 'taken' }),
    ).rejects.toMatchObject({
      name: 'SinkApiError',
      code: 'conflict',
      status: 409,
    } satisfies Partial<SinkApiError>)

    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(JSON.stringify({ statusMessage: 'Unauthorized' }), {
        status: 401,
        headers: { 'content-type': 'application/json' },
      }),
    )

    await expect(getLinkCounters(profile, { slug: 'taken' })).rejects.toMatchObject({
      name: 'SinkApiError',
      code: 'unauthorized',
      status: 401,
    } satisfies Partial<SinkApiError>)
  })

  it('coerces counter row numbers cleanly', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify({
          data: [{ id: 'abc', visits: '42', visitors: '19', referers: '3' }],
        }),
        { status: 200, headers: { 'content-type': 'application/json' } },
      ),
    )

    const rows = await getLinkCounters(profile, { id: 'abc' })
    expect(rows).toEqual([{ id: 'abc', visits: 42, visitors: 19, referers: 3 }])
  })

  it('parses tag counts returned as { name, count } objects from /api/link/tags', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(
        JSON.stringify([
          { name: 'work', count: 5 },
          { name: 'docs', count: 2 },
        ]),
        {
          status: 200,
          headers: { 'content-type': 'application/json' },
        },
      ),
    )

    const tags = await listTags(profile)
    expect(tags).toEqual([
      { name: 'work', count: 5 },
      { name: 'docs', count: 2 },
    ])
  })

  it('formats SinkApiError codes into user-friendly localized messages', () => {
    const t = (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) =>
      translate('en-US', key, vars)
    expect(formatSinkError(new SinkApiError('unauthorized', '401', 401), t)).toBe(
      t('error.unauthorized'),
    )
    expect(formatSinkError(new SinkApiError('conflict', '409', 409), t)).toBe(t('error.conflict'))
    expect(formatSinkError(new SinkApiError('network', 'Failed to fetch'), t)).toBe(
      t('error.network'),
    )
  })
})
