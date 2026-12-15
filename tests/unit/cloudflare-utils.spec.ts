import type { H3Event } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { collectAccessLog, writeAccessLog } from '../../server/utils/access-log'
import { readAccessLog } from '../../server/utils/analytics-fields'
import { createAnalyticsQuery } from '../../server/utils/analytics-sql'
import { useWAE } from '../../server/utils/cloudflare'

const event = {
  context: {
    cloudflare: { env: {} },
    link: { id: 'link-id' },
  },
} as unknown as H3Event

const query = createAnalyticsQuery('sink').selectAll().where('blob1', '=', 'private-slug')
const request = {
  query: 'select * from events.analyticsEngine."sink" where blob1 = $1',
  params: ['private-slug'],
}

function bindingEvent(execute: () => Promise<unknown>) {
  return { context: { cloudflare: { env: { ANALYTICS_SQL: { query: execute } } } } } as unknown as H3Event
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('incoming UTM logging', () => {
  function collect(query: string) {
    vi.stubGlobal('getHeader', () => undefined)
    vi.stubGlobal('getRequestIP', () => '127.0.0.1')
    vi.stubGlobal('getRequestHost', () => 'go.example.com')
    vi.stubGlobal('getRequestProtocol', () => 'https')
    vi.stubGlobal('getRequestURL', vi.fn(() => new URL(`https://go.example.com/event${query}`)))
    vi.stubGlobal('useRuntimeConfig', () => ({ redirectWithQuery: false }))
    return collectAccessLog({
      path: `/event${query}`,
      context: {
        cloudflare: { request: { cf: {} } },
        link: { id: 'event-id', slug: 'event', url: 'https://example.com/?utm_source=destination' },
      },
    } as unknown as H3Event)!
  }

  it('reads historical visits as untagged without shifting the domain', () => {
    const row = { index1: 'event-id', timestamp: '2023-11-14 22:13:20', blob17: 'go.example.com' }
    expect(readAccessLog(row)).toMatchObject({ domain: 'go.example.com', utm_source: '', utm_campaign: '' })
  })

  it('skips URL parsing without a query string', () => {
    expect(collect('').logs).toMatchObject({ utm_source: '', utm_campaign: '' })
    expect(getRequestURL).not.toHaveBeenCalled()
  })

  it.each([
    ['?utm_source=wechat&utm_source=xhs&utm_campaign=Open+Day', 'wechat', 'Open Day'],
    ['?utm_campaign=+spring%0A+&utm_source=+posters%2Cprint+', 'posters,print', 'spring'],
    ['?utm_medium=qr', '', ''],
    [`?utm_source=${'x'.repeat(129)}&utm_campaign=${'春'.repeat(129)}`, 'x'.repeat(128), '春'.repeat(128)],
  ])('records only the incoming UTM labels for %s', (query, source, campaign) => {
    const { logs, click } = collect(query)
    expect(logs).toMatchObject({ utm_source: source, utm_campaign: campaign })
    expect(click).not.toHaveProperty('utm_source')
    expect(click).not.toHaveProperty('utm_campaign')
  })
})

describe('writeAccessLog', () => {
  it('keeps field positions stable when optional fields are missing', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const writeDataPoint = vi.fn()
    const context = { cloudflare: { env: { ANALYTICS: { writeDataPoint } } }, link: { id: 'link-id' } }
    writeAccessLog({ context } as unknown as H3Event, {
      slug: 'example',
      ip: '192.0.2.1',
      city: 'London',
      domain: 'go.example.com',
      longitude: -0.12,
    })

    expect(writeDataPoint).toHaveBeenCalledWith({
      indexes: ['link-id'],
      blobs: ['example', '', '', '192.0.2.1', '', '', '', 'London', '', '', '', '', '', '', '', '', 'go.example.com', '', ''],
      doubles: [0, -0.12],
    })
  })

  it('silently skips production writes without an Analytics Engine binding', () => {
    vi.stubEnv('NODE_ENV', 'production')

    expect(() => writeAccessLog(event, {})).not.toThrow()
  })
})

describe('useWAE', () => {
  it.each([
    { cfAccountId: '', cfApiToken: 'token' },
    { cfAccountId: 'account', cfApiToken: '' },
  ])('returns empty data without requesting when credentials are incomplete', async (config) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('useRuntimeConfig', () => config)
    vi.stubGlobal('$fetch', fetchMock)

    await expect(useWAE(event, query)).resolves.toEqual({ data: [] })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('queries the binding without a token or explicit account scope', async () => {
    const result = { data: [{ visits: 5 }] }
    const execute = vi.fn().mockResolvedValue(result)
    vi.stubGlobal('useRuntimeConfig', () => ({}))

    await expect(useWAE(bindingEvent(execute), query)).resolves.toEqual(result)
    expect(execute).toHaveBeenCalledWith(request)
  })

  it('sends the same query with account scope over HTTP when no binding exists', async () => {
    const result = { data: [{ visits: 5 }] }
    const fetchMock = vi.fn().mockResolvedValue(result)
    vi.stubGlobal('useRuntimeConfig', () => ({ cfAccountId: 'account', cfApiToken: 'token' }))
    vi.stubGlobal('$fetch', fetchMock)

    await expect(useWAE(event, query)).resolves.toEqual(result)
    expect(fetchMock).toHaveBeenCalledWith('https://api.cloudflare.com/client/v4/analytics/sql', {
      method: 'POST',
      headers: { Authorization: 'Bearer token' },
      body: { ...request, scope: { accountTag: 'account' } },
      retry: 1,
      retryDelay: 100,
    })
  })

  it('retries transient binding errors once', async () => {
    const execute = vi.fn().mockRejectedValueOnce({ retryable: true }).mockResolvedValue({ data: [] })
    vi.stubGlobal('useRuntimeConfig', () => ({}))

    await expect(useWAE(bindingEvent(execute), query)).resolves.toEqual({ data: [] })
    expect(execute).toHaveBeenCalledTimes(2)
  })

  it.each([false, true])('never switches accounts after a binding failure (retryable %s)', async (retryable) => {
    const execute = vi.fn().mockRejectedValue(Object.assign(new Error('private-slug'), { retryable }))
    const fetchMock = vi.fn()
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('useRuntimeConfig', () => ({ cfAccountId: 'account', cfApiToken: 'secret-token' }))
    vi.stubGlobal('$fetch', fetchMock)

    await expect(useWAE(bindingEvent(execute), query)).rejects.toMatchObject({ statusCode: 502 })
    expect(execute).toHaveBeenCalledTimes(retryable ? 2 : 1)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(JSON.stringify(log.mock.calls)).not.toContain('private-slug')
  })

  it('keeps HTTP error bodies and credentials out of logs and responses', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('useRuntimeConfig', () => ({ cfAccountId: 'account', cfApiToken: 'secret-token' }))
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValue({ status: 422, data: 'private-slug' }))

    await expect(useWAE(event, query)).rejects.toMatchObject({ statusCode: 502, statusMessage: 'Analytics query failed' })
    expect(log).toHaveBeenCalledWith('[analytics] SQL request failed', { transport: 'http', status: 422 })
  })
})
