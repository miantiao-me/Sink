import type { H3Event } from 'nitro/h3'

import { collectAccessLog, writeAccessLog } from '../../server/services/analytics/access-log'
import { executeAnalyticsQuery } from '../../server/services/analytics/client'
import { readAccessLog } from '../../server/services/analytics/fields'
import { createAnalyticsQuery } from '../../server/services/analytics/sql'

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
  function collect(queryString: string, purpose = 'navigate') {
    const url = `https://go.example.com/event${queryString}`
    return collectAccessLog({
      req: new Request(url, {
        headers: {
          purpose,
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
      trafficType: 'regular',
      domain: 'go.example.com',
      utm_source: '',
      utm_campaign: '',
    })
  })

  it('uses the same classification for the stored event and click webhook', () => {
    const { logs, click } = collect('', 'prefetch')
    expect(logs.trafficCode).toBe(2)
    expect(click.trafficType).toBe('preview')
    expect(readAccessLog({ index1: 'id', timestamp: '', double3: 2 }).trafficType).toBe(
      click.trafficType,
    )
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
      doubles: [0, -0.12, 0],
    })
  })

  it('silently skips production writes without an Analytics Engine binding', () => {
    vi.stubEnv('NODE_ENV', 'production')
    expect(() => writeAccessLog(makeEnvEvent(), {})).not.toThrow()
  })
})

describe('executeAnalyticsQuery', () => {
  it('returns empty data when no ANALYTICS_SQL binding exists', async () => {
    await expect(executeAnalyticsQuery(makeEnvEvent(), query)).resolves.toEqual({ data: [] })
  })

  it('queries the ANALYTICS_SQL binding directly', async () => {
    const result = { data: [{ visits: 5 }] }
    const execute = vi.fn().mockResolvedValue(result)

    await expect(executeAnalyticsQuery(bindingEvent(execute), query)).resolves.toEqual(result)
    expect(execute).toHaveBeenCalledWith(request)
  })

  it('retries transient binding errors once', async () => {
    const execute = vi
      .fn()
      .mockRejectedValueOnce({ retryable: true })
      .mockResolvedValue({ data: [] })

    await expect(executeAnalyticsQuery(bindingEvent(execute), query)).resolves.toEqual({ data: [] })
    expect(execute).toHaveBeenCalledTimes(2)
  })

  it.each([false, true])(
    'sanitizes binding errors in logs and responses (retryable %s)',
    async (retryable) => {
      const execute = vi
        .fn()
        .mockRejectedValue(
          Object.assign(new Error('private-slug'), { retryable, status: 500, code: 'QUERY_ERROR' }),
        )
      const log = vi.spyOn(console, 'error').mockImplementation(() => {})

      await expect(executeAnalyticsQuery(bindingEvent(execute), query)).rejects.toMatchObject({
        status: 502,
        statusText:
          'Analytics query failed. Verify the ANALYTICS_SQL binding and dataset configuration.',
      })
      expect(execute).toHaveBeenCalledTimes(retryable ? 2 : 1)
      expect(log).toHaveBeenCalledWith('[analytics] ANALYTICS_SQL query failed', {
        status: 500,
        code: 'QUERY_ERROR',
        retryable,
      })
      expect(JSON.stringify(log.mock.calls)).not.toContain('private-slug')
    },
  )
})
