import type { H3Event } from 'nitro/h3'

import { collectAccessLog, writeAccessLog } from '../../server/utils/access-log'
import { readAccessLog } from '../../server/utils/analytics-fields'
import { createAnalyticsQuery } from '../../server/utils/analytics-sql'
import { useWAE } from '../../server/utils/cloudflare'

function makeEnvEvent(env: Record<string, unknown> = {}): H3Event {
  return {
    context: {
      cloudflare: { env },
      link: { id: 'link-id' },
    },
  } as unknown as H3Event
}

const query = createAnalyticsQuery('sink').selectAll().where('blob1', '=', 'private-slug')
const request = {
  query: 'select * from events.analyticsEngine."sink" where blob1 = $1',
  params: ['private-slug'],
}

function bindingEvent(execute: () => Promise<unknown>, extraEnv: Record<string, unknown> = {}) {
  return makeEnvEvent({ ...extraEnv, ANALYTICS_SQL: { query: execute } })
}

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllEnvs()
  vi.unstubAllGlobals()
})

describe('incoming UTM logging', () => {
  function collect(queryString: string) {
    const url = `https://go.example.com/event${queryString}`
    return collectAccessLog({
      req: new Request(url, {
        headers: {
          host: 'go.example.com',
          'cf-connecting-ip': '127.0.0.1',
        },
      }),
      url: new URL(url),
      context: {
        cloudflare: { env: {}, request: { cf: {} } },
        link: { id: 'event-id', slug: 'event', url: 'https://example.com/?utm_source=destination' },
      },
    } as unknown as H3Event)!
  }

  it('reads historical visits as untagged without shifting the domain', () => {
    const row = { index1: 'event-id', timestamp: '2023-11-14 22:13:20', blob17: 'go.example.com' }
    expect(readAccessLog(row)).toMatchObject({
      domain: 'go.example.com',
      utm_source: '',
      utm_campaign: '',
    })
  })

  it('records empty UTM labels without a query string', () => {
    expect(collect('').logs).toMatchObject({ utm_source: '', utm_campaign: '' })
  })

  it.each([
    ['?utm_source=wechat&utm_source=xhs&utm_campaign=Open+Day', 'wechat', 'Open Day'],
    ['?utm_campaign=+spring%0A+&utm_source=+posters%2Cprint+', 'posters,print', 'spring'],
    ['?utm_medium=qr', '', ''],
    [
      `?utm_source=${'x'.repeat(129)}&utm_campaign=${'春'.repeat(129)}`,
      'x'.repeat(128),
      '春'.repeat(128),
    ],
  ])('records only the incoming UTM labels for %s', (queryString, source, campaign) => {
    const { logs, click } = collect(queryString)
    expect(logs).toMatchObject({ utm_source: source, utm_campaign: campaign })
    expect(click).not.toHaveProperty('utm_source')
    expect(click).not.toHaveProperty('utm_campaign')
  })
})

describe('writeAccessLog', () => {
  it('keeps field positions stable when optional fields are missing', () => {
    vi.stubEnv('NODE_ENV', 'production')
    const writeDataPoint = vi.fn()
    const context = {
      cloudflare: { env: { ANALYTICS: { writeDataPoint } } },
      link: { id: 'link-id' },
    }
    writeAccessLog({ context } as unknown as H3Event, {
      slug: 'example',
      ip: '192.0.2.1',
      city: 'London',
      domain: 'go.example.com',
      longitude: -0.12,
    })

    expect(writeDataPoint).toHaveBeenCalledWith({
      indexes: ['link-id'],
      blobs: [
        'example',
        '',
        '',
        '192.0.2.1',
        '',
        '',
        '',
        'London',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        '',
        'go.example.com',
        '',
        '',
      ],
      doubles: [0, -0.12],
    })
  })

  it('silently skips production writes without an Analytics Engine binding', () => {
    vi.stubEnv('NODE_ENV', 'production')
    expect(() => writeAccessLog(makeEnvEvent(), {})).not.toThrow()
  })
})

describe('useWAE', () => {
  it.each([
    { SINK_CF_ACCOUNT_ID: '', SINK_CF_API_TOKEN: 'token' },
    { SINK_CF_ACCOUNT_ID: 'account', SINK_CF_API_TOKEN: '' },
  ])('returns empty data without requesting when credentials are incomplete', async (env) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(useWAE(makeEnvEvent(env), query)).resolves.toEqual({ data: [] })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('queries the binding without a token or explicit account scope', async () => {
    const result = { data: [{ visits: 5 }] }
    const execute = vi.fn().mockResolvedValue(result)

    await expect(useWAE(bindingEvent(execute), query)).resolves.toEqual(result)
    expect(execute).toHaveBeenCalledWith(request)
  })

  it('sends the same query with account scope over HTTP when no binding exists', async () => {
    const result = { data: [{ visits: 5 }] }
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify(result), {
        status: 200,
        headers: { 'content-type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const envEvent = makeEnvEvent({ SINK_CF_ACCOUNT_ID: 'account', SINK_CF_API_TOKEN: 'token' })
    await expect(useWAE(envEvent, query)).resolves.toEqual(result)
    expect(fetchMock).toHaveBeenCalledOnce()
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://api.cloudflare.com/client/v4/analytics/sql')
    expect(init.method).toBe('POST')
    expect(JSON.parse(String(init.body))).toEqual({ ...request, scope: { accountTag: 'account' } })
  })

  it('retries transient binding errors once', async () => {
    const execute = vi
      .fn()
      .mockRejectedValueOnce({ retryable: true })
      .mockResolvedValue({ data: [] })

    await expect(useWAE(bindingEvent(execute), query)).resolves.toEqual({ data: [] })
    expect(execute).toHaveBeenCalledTimes(2)
  })

  it.each([false, true])(
    'never switches accounts after a binding failure (retryable %s)',
    async (retryable) => {
      const execute = vi
        .fn()
        .mockRejectedValue(Object.assign(new Error('private-slug'), { retryable }))
      const fetchMock = vi.fn()
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})
      vi.stubGlobal('fetch', fetchMock)

      const envEvent = bindingEvent(execute, {
        SINK_CF_ACCOUNT_ID: 'account',
        SINK_CF_API_TOKEN: 'secret-token',
      })
      await expect(useWAE(envEvent, query)).rejects.toMatchObject({ status: 502 })
      expect(execute).toHaveBeenCalledTimes(retryable ? 2 : 1)
      expect(fetchMock).not.toHaveBeenCalled()
      expect(JSON.stringify(log.mock.calls)).not.toContain('private-slug')
    },
  )

  it('keeps HTTP error bodies and credentials out of logs and responses', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('private-slug', { status: 422 })))

    const envEvent = makeEnvEvent({
      SINK_CF_ACCOUNT_ID: 'account',
      SINK_CF_API_TOKEN: 'secret-token',
    })
    await expect(useWAE(envEvent, query)).rejects.toMatchObject({
      status: 502,
      statusText: 'Analytics query failed',
    })
    expect(log).toHaveBeenCalledWith('[analytics] SQL request failed', {
      transport: 'http',
      status: 422,
    })
  })
})
