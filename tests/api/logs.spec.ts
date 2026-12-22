import { env } from 'cloudflare:workers'

import { fetch, fetchWithAuth } from '../utils'

describe('/api/logs/events', () => {
  it('returns events data with valid auth', async () => {
    const response = await fetchWithAuth('/api/logs/events?slug=0&limit=10')

    expect(response.status).toBe(200)

    const data = await response.json<unknown[]>()
    expect(data).toBeInstanceOf(Array)
    expect(data.length).toBeLessThanOrEqual(10)
  })

  it('maps duplicate events to distinct IDs without exposing IPs', async ({ onTestFinished }) => {
    const row = {
      timestamp: '2023-11-14 22:13:20',
      blob1: 'example',
      blob4: '192.0.2.1',
      blob17: 'go.example.com',
      double1: 1.5,
    }
    const query = vi.spyOn(env.ANALYTICS_SQL, 'query').mockResolvedValueOnce({
      data: [row, row],
      rows: 2,
      statistics: { elapsed_ms: 1, rows_read: 2, bytes_read: 64 },
    })
    onTestFinished(() => query.mockRestore())

    const response = await fetchWithAuth(
      '/api/logs/events?slug=example&startAt=1700000000&endAt=1700000060&limit=10',
    )
    expect(response.status).toBe(200)
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({
        params: ['example', '2023-11-14T22:13:20.000Z', '2023-11-14T22:14:20.000Z'],
      }),
    )
    const rows = await response.json<Record<string, unknown>[]>()
    expect(rows).toHaveLength(2)
    for (const event of rows) {
      expect(event).toMatchObject({
        slug: 'example',
        domain: 'go.example.com',
        timestamp: 1700000000,
        latitude: 1.5,
        longitude: 0,
      })
      expect(event).not.toHaveProperty('ip')
    }
    expect(rows[0]?.id).not.toBe(rows[1]?.id)
  })

  it('returns data without slug filter', async () => {
    const response = await fetchWithAuth('/api/logs/events?limit=10')

    expect(response.status).toBe(200)
    expect(await response.json()).toBeInstanceOf(Array)
  })

  it.each(['0', '9007199254740991'])('rejects invalid limit %s', async (limit) => {
    const response = await fetchWithAuth(`/api/logs/events?limit=${limit}`)

    expect(response.status).toBe(400)
  })

  it('returns 401 when accessing without auth', async () => {
    const response = await fetch('/api/logs/events?limit=10')

    expect(response.status).toBe(401)
  })
})

describe('/api/logs/locations', () => {
  it('returns locations data with valid auth', async () => {
    const response = await fetchWithAuth('/api/logs/locations?slug=0&limit=10')

    expect(response.status).toBe(200)

    const data = (await response.json()) as { data: unknown[] }
    expect(data).toHaveProperty('data')
    expect(data.data.length).toBeLessThanOrEqual(10)
  })

  it('returns locations with time filter', async () => {
    const now = Math.floor(Date.now() / 1000)
    const response = await fetchWithAuth(
      `/api/logs/locations?slug=1&startAt=${now - 86400}&endAt=${now}&limit=10`,
    )

    expect(response.status).toBe(200)
    const data = (await response.json()) as { data: unknown[] }
    expect(data.data.length).toBeLessThanOrEqual(10)
  })

  it('returns data without slug filter', async () => {
    const response = await fetchWithAuth('/api/logs/locations?limit=10')

    expect(response.status).toBe(200)
    const data = (await response.json()) as { data: unknown[] }
    expect(data.data.length).toBeLessThanOrEqual(10)
  })

  it('rejects an invalid limit', async () => {
    const response = await fetchWithAuth('/api/logs/locations?limit=0')

    expect(response.status).toBe(400)
  })

  it('returns 401 when accessing without auth', async () => {
    const response = await fetch('/api/logs/locations?limit=10')

    expect(response.status).toBe(401)
  })
})
