import type { H3Event } from 'h3'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { writeAccessLog } from '../../server/utils/access-log'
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
      blobs: ['example', '', '', '192.0.2.1', '', '', '', 'London', '', '', '', '', '', '', '', '', 'go.example.com'],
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
