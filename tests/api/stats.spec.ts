import { env } from 'cloudflare:workers'

import { fetchWithAuth } from '../utils'

describe('/api/stats/counters', () => {
  it('rejects unsupported traffic types instead of returning all visits', async () => {
    expect((await fetchWithAuth('/api/stats/counters?trafficType=unknown')).status).toBe(400)
  })

  it('returns counters data with valid auth', async () => {
    const response = await fetchWithAuth('/api/stats/counters?slug=0')

    expect(response.status).toBe(200)

    const data = await response.json()
    expect(data).toHaveProperty('data')
  })
})

describe('/api/stats/metrics', () => {
  it('returns metrics data with valid auth and type', async () => {
    const response = await fetchWithAuth('/api/stats/metrics?slug=0&type=browser')

    expect(response.status).toBe(200)

    const data = await response.json()
    expect(data).toHaveProperty('data')
  })

  it.each(['os', 'device', 'country', 'referer', 'utm_source', 'utm_campaign'])(
    'accepts the %s metric type',
    async (type) => {
      const response = await fetchWithAuth(`/api/stats/metrics?slug=0&type=${type}`)
      expect(response.status).toBe(200)
    },
  )

  it.each(['wechat', '', 'posters,print'])(
    'accepts an exact UTM source filter: %s',
    async (source) => {
      const response = await fetchWithAuth(
        `/api/stats/metrics?type=utm_campaign&utm_campaign=Spring&utm_source=${encodeURIComponent(source)}`,
      )
      expect(response.status).toBe(200)
    },
  )

  it.each(['bad\nsource', 'x'.repeat(129)])(
    'rejects invalid UTM source filters',
    async (source) => {
      const response = await fetchWithAuth(
        `/api/stats/metrics?type=utm_campaign&utm_campaign=Spring&utm_source=${encodeURIComponent(source)}`,
      )
      expect(response.status).toBe(400)
    },
  )

  it('returns 400 for invalid metric type', async () => {
    const response = await fetchWithAuth('/api/stats/metrics?slug=0&type=invalid')

    expect(response.status).toBe(400)
  })

  it('returns 400 when type parameter is missing', async () => {
    const response = await fetchWithAuth('/api/stats/metrics?slug=0')

    expect(response.status).toBe(400)
  })
})

describe('/api/stats/metrics/batch', () => {
  it('shares filters and returns successful dimensions when another query fails', async ({
    onTestFinished,
  }) => {
    const query = vi
      .spyOn(env.ANALYTICS_SQL, 'query')
      .mockResolvedValueOnce({
        data: [{ name: 'SG', count: 12 }],
        rows: 1,
        statistics: { elapsed_ms: 1, rows_read: 1, bytes_read: 16 },
      })
      .mockRejectedValueOnce(new Error('Unavailable'))
    onTestFinished(() => query.mockRestore())

    const response = await fetchWithAuth(
      '/api/stats/metrics/batch?types=country,country,os&slug=go&limit=10',
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      data: { country: [{ name: 'SG', count: 12 }], os: null },
    })
    expect(query).toHaveBeenCalledTimes(2)
    expect(query.mock.calls.map(([request]) => request.params)).toEqual([['go'], ['go']])
  })

  it.each(['country,unknown', 'country,region,city,os,browser,device'])(
    'rejects an invalid dimension list %s',
    async (types) => {
      expect((await fetchWithAuth(`/api/stats/metrics/batch?types=${types}`)).status).toBe(400)
    },
  )
})

describe('/api/stats/views', () => {
  it('returns views data with valid auth and unit', async () => {
    const response = await fetchWithAuth('/api/stats/views?slug=0&unit=day')

    expect(response.status).toBe(200)

    const data = await response.json()
    expect(data).toHaveProperty('data')
  })

  it.each(['minute', 'hour'])('accepts the %s view unit', async (unit) => {
    const response = await fetchWithAuth(`/api/stats/views?slug=0&unit=${unit}`)
    expect(response.status).toBe(200)
  })

  it('accepts an offset-style timezone', async () => {
    const response = await fetchWithAuth(
      '/api/stats/views?slug=0&unit=day&clientTimezone=Etc/GMT-8',
    )
    expect(response.status).toBe(200)
  })

  it('returns 400 for invalid clientTimezone format', async () => {
    const response = await fetchWithAuth(
      '/api/stats/views?slug=0&unit=day&clientTimezone=invalid<>timezone',
    )

    expect(response.status).toBe(400)
  })

  it('returns 400 for invalid unit', async () => {
    const response = await fetchWithAuth('/api/stats/views?slug=0&unit=invalid')

    expect(response.status).toBe(400)
  })

  it('returns 400 when unit parameter is missing', async () => {
    const response = await fetchWithAuth('/api/stats/views?slug=0')

    expect(response.status).toBe(400)
  })
})

describe('/api/stats/heatmap', () => {
  it('supports clientTimezone parameter', async () => {
    const response = await fetchWithAuth('/api/stats/heatmap?clientTimezone=Asia/Shanghai')

    expect(response.status).toBe(200)
  })

  it('accepts an offset-style timezone', async () => {
    const response = await fetchWithAuth('/api/stats/heatmap?clientTimezone=Etc/GMT-8')
    expect(response.status).toBe(200)
  })

  it('returns 400 for invalid clientTimezone format', async () => {
    const response = await fetchWithAuth('/api/stats/heatmap?clientTimezone=invalid<>timezone')

    expect(response.status).toBe(400)
  })
})

describe('/api/stats/export', () => {
  it('exports Analytics SQL rows in CSV column order', async ({ onTestFinished }) => {
    const query = vi.spyOn(env.ANALYTICS_SQL, 'query').mockResolvedValueOnce({
      data: [{ views: 12, viewer: 8, referer: 3, slug: 'go', url: 'https://example.com/a,b' }],
      rows: 1,
      statistics: { elapsed_ms: 1, rows_read: 1, bytes_read: 48 },
    })
    onTestFinished(() => query.mockRestore())

    const response = await fetchWithAuth('/api/stats/export')

    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toContain('text/csv')

    const csv = await response.text()
    expect(csv.trim()).toBe('slug,url,viewer,views,referer\ngo,"https://example.com/a,b",8,12,3')
  })

  it('returns 400 for invalid time range', async () => {
    const now = Math.floor(Date.now() / 1000)
    const response = await fetchWithAuth(`/api/stats/export?startAt=${now}&endAt=${now - 86400}`)

    expect(response.status).toBe(400)
  })
})
