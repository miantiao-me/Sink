import { env } from 'cloudflare:workers'
import type { H3Event } from 'nitro/h3'

import { links } from '../../server/database/schema'
import {
  buildAccessExportQuery,
  buildCountersQuery,
  buildEventsQuery,
  buildHeatmapQuery,
  buildLocationsQuery,
  buildMetricsQuery,
  buildViewsQuery,
} from '../../server/services/analytics/queries'
import { compileAnalyticsQuery } from '../../server/services/analytics/sql'
import { FilterQuerySchema, type FilterQuery, type Query } from '../../shared/schemas/query'
import { serializeMetricValues } from '../../shared/utils/metric-values'
import { db, deleteStoredLinks } from '../utils'

vi.hoisted(() => {
  vi.stubGlobal('useRuntimeConfig', () => ({
    dataset: 'sink',
    listQueryLimit: '500',
    adminEmails: 'admin@example.com',
  }))
})
afterAll(() => {
  vi.unstubAllGlobals()
})

const event = { context: { authMethod: 'site-token', userEmail: 'root@localhost' } } as H3Event
const filters: FilterQuery = { slug: 'abc' }

describe('analytics query builders', () => {
  it('uses automatic sample weights and distinct counts for counters', async () => {
    const request = compileAnalyticsQuery(await buildCountersQuery(filters, event))
    expect(request.query).toContain(
      "COUNT(*) as visits, COUNT(DISTINCT blob4) as visitors, COUNT(DISTINCT blob5) - if(countIf(blob5 = '') > 0, 1, 0) as referers",
    )
    expect(request.query).not.toContain('limit')
    expect(request.params).toEqual(['abc'])
  })

  it('excludes the empty referrer from exported counts', async () => {
    const request = compileAnalyticsQuery(await buildAccessExportQuery({}, event))
    expect(request.query).toContain(
      "COUNT(DISTINCT blob5) - if(countIf(blob5 = '') > 0, 1, 0) as referer",
    )
    expect(request.query).toContain('COUNT(*) as views')
  })

  it('preserves explicit startAt without adding the default retention window', async () => {
    const compiled = compileAnalyticsQuery(
      await buildCountersQuery({ ...filters, startAt: 1700000000 }, event),
    )

    expect(compiled.query).toContain('timestamp >= $2')
    expect(compiled.params).toEqual(['abc', '2023-11-14T22:13:20.000Z'])
    expect(compiled.query).not.toContain('NOW() - INTERVAL')
  })

  it('keeps epoch bounds and rejects dates outside the supported range', async () => {
    const { query, params } = compileAnalyticsQuery(
      await buildCountersQuery({ startAt: 0, endAt: 0 }, event),
    )
    expect(query).not.toContain('NOW()')
    expect(params).toEqual(['1970-01-01T00:00:00.000Z', '1970-01-01T00:00:00.000Z'])
    await expect(
      buildCountersQuery({ startAt: Number.MAX_SAFE_INTEGER }, event),
    ).rejects.toMatchObject({ statusCode: 400 })
  })

  it('scopes non-admin overview counters without grouping by index1', async () => {
    const nonAdminEvent = {
      context: {
        authMethod: 'access-user',
        userEmail: `no-links-${crypto.randomUUID()}@example.com`,
        cloudflare: { env },
      },
    } as unknown as H3Event

    const compiled = compileAnalyticsQuery(await buildCountersQuery({}, nonAdminEvent))
    expect(compiled.query).toContain('1 = 0')
    expect(compiled.query).not.toContain('group by')
  })

  it('scopes analytics to the owned slug when links share an ID', async () => {
    const suffix = crypto.randomUUID()
    const ownSlug = `owned-${suffix}`
    const secondSlug = `second-${suffix}`
    const otherSlug = `other-${suffix}`
    const ownerEmail = `${suffix}@example.com`
    const id = 'a:z'
    const url = 'https://example.com/'
    const now = Math.floor(Date.now() / 1000)
    const record = { id, url, normalizedUrl: url, createdAt: now, updatedAt: now }
    const nonAdminEvent = {
      context: { authMethod: 'access-user', userEmail: ownerEmail, cloudflare: { env } },
    } as unknown as H3Event

    await db.insert(links).values([
      { ...record, slug: ownSlug, ownerEmail },
      { ...record, slug: secondSlug, ownerEmail },
      { ...record, slug: otherSlug, ownerEmail: 'other@example.com' },
    ])
    try {
      for (const query of [{}, { id }, { id: `${id},,${id}` }]) {
        const compiled = compileAnalyticsQuery(await buildCountersQuery(query, nonAdminEvent))
        expect(compiled.query).toContain("format('{}:{}', hex(index1), blob1) in (")
        expect(compiled.params).toEqual(
          expect.arrayContaining([`613A7A:${ownSlug}`, `613A7A:${secondSlug}`]),
        )
        expect(compiled.params).not.toContain(`613A7A:${otherSlug}`)
      }
      const scoped = compileAnalyticsQuery(
        await buildCountersQuery({ slug: ownSlug }, nonAdminEvent),
      )
      expect(scoped.params).toEqual([ownSlug, `613A7A:${ownSlug}`])
      const outsideScope = compileAnalyticsQuery(
        await buildCountersQuery({ slug: otherSlug }, nonAdminEvent),
      )
      expect(outsideScope.query).toContain('1 = 0')

      const missingIds = Array.from({ length: 101 }, (_, i) => `other-${i}`)
      await expect(
        buildCountersQuery({ id: [id, ...missingIds].join(',') }, nonAdminEvent),
      ).rejects.toMatchObject({ statusCode: 404 })
    } finally {
      await deleteStoredLinks([ownSlug, secondSlug, otherSlug])
    }
  })

  it('compiles views buckets with the client timezone and no LIMIT', async () => {
    const compiled = compileAnalyticsQuery(
      await buildViewsQuery({ ...filters, unit: 'hour', clientTimezone: 'Asia/Shanghai' }, event),
    )

    expect(compiled.query).toContain(
      "formatDateTime(timestamp, '%Y-%m-%d %H', 'Asia/Shanghai') as time",
    )
    expect(compiled.query).toContain('group by time')
    expect(compiled.query).not.toContain('limit')
  })

  it('falls back to Etc/UTC for an unknown client timezone', async () => {
    const compiled = compileAnalyticsQuery(
      await buildViewsQuery({ unit: 'day', clientTimezone: 'Not/A-Zone' }, event),
    )

    expect(compiled.query).toContain("'Etc/UTC'")
  })

  it('compiles the heatmap without a LIMIT clause', async () => {
    const compiled = compileAnalyticsQuery(
      await buildHeatmapQuery({ clientTimezone: 'Etc/UTC' }, event),
    )

    expect(compiled.query).toContain('group by weekday, hour')
    expect(compiled.query).not.toContain('limit')
  })

  it('inlines the validated row limit for metrics', async () => {
    const query: Query & { type: 'browser' } = { type: 'browser', limit: 25 }
    const compiled = compileAnalyticsQuery(await buildMetricsQuery(query, event))

    expect(compiled.query).toContain('group by name order by count desc limit 25')
  })

  it.each([
    ['utm_source', 'blob18'],
    ['utm_campaign', 'blob19'],
  ] as const)('groups by %s and matches both labels exactly', async (type, column) => {
    const filters = { utm_source: 'posters,print', utm_campaign: '' }
    const metrics = compileAnalyticsQuery(
      await buildMetricsQuery({ type, ...filters, limit: 10 }, event),
    )
    expect(metrics.query).toContain(`select ${column} as name`)
    for (const request of [
      metrics,
      compileAnalyticsQuery(await buildCountersQuery(filters, event)),
    ]) {
      expect(request.query).toContain('blob18 = $1 and blob19 = $2')
      expect(request.params).toEqual(['posters,print', ''])
    }
  })

  it('groups metrics by domain using blob17', async () => {
    const compiled = compileAnalyticsQuery(
      await buildMetricsQuery({ type: 'domain', domain: 'go.example.com', limit: 10 }, event),
    )

    expect(compiled.query).toContain(
      'select blob17 as name, COUNT(*) as count from events.analyticsEngine."sink" where blob17 in ($1)',
    )
    expect(compiled.params).toEqual(['go.example.com'])
  })

  it('bounds unbounded queries to the 90-day retention window without parameters', async () => {
    for (const compiled of [
      compileAnalyticsQuery(await buildEventsQuery({ limit: 25 }, event)),
      compileAnalyticsQuery(await buildLocationsQuery({ limit: 25 }, event)),
      compileAnalyticsQuery(await buildAccessExportQuery({}, event)),
      compileAnalyticsQuery(await buildCountersQuery({}, event)),
      compileAnalyticsQuery(
        await buildViewsQuery({ unit: 'minute', clientTimezone: 'Etc/UTC' }, event),
      ),
      compileAnalyticsQuery(await buildHeatmapQuery({ clientTimezone: 'Etc/UTC' }, event)),
    ]) {
      expect(compiled.query).toContain(
        'from events.analyticsEngine."sink" where timestamp >= NOW() - INTERVAL \'90\' DAY',
      )
      expect(compiled.params).toEqual([])
    }
  })
})

it('combines traffic, multiple exclusions and exact campaign labels', async () => {
  const result = compileAnalyticsQuery(
    await buildCountersQuery(
      {
        trafficType: 'preview',
        excludeCountry: 'DE,GB',
        excludeUtmSource: 'news,print',
        utm_campaign: '',
        browser: 'Chrome,Firefox',
      },
      event,
    ),
  )
  expect(result.query).toContain('double3 = ')
  expect(result.query).toContain('blob6 not in')
  expect(result.query).toContain('blob18 not in')
  expect(result.query).toContain('blob12 in')
  expect(result.params).toEqual(
    expect.arrayContaining([2, 'DE', 'GB', 'news,print', 'Chrome', 'Firefox', '']),
  )
})

it('applies chart exclusions to exact device, location and link labels', async () => {
  const query = FilterQuerySchema.parse({
    deviceType: serializeMetricValues('deviceType', ['']),
    excludeDevice: serializeMetricValues('device', ['Example, XL', 'tablet']),
    excludeCity: 'Berlin',
    excludeLanguage: 'en',
    excludeRegion: 'CA',
    excludeTimezone: 'Europe/London',
    excludeBrowserType: 'crawler',
    excludeDomain: 'go.example.com',
    excludeSlug: 'abc',
  })
  const result = compileAnalyticsQuery(await buildCountersQuery(query, event))
  expect(result.query).toContain('blob15 in')
  for (const column of [1, 7, 8, 9, 10, 13, 14, 17])
    expect(result.query).toContain('blob' + column + ' not in')
  expect(result.params).toEqual(
    expect.arrayContaining([
      '',
      'Example, XL',
      'tablet',
      'Berlin',
      'en',
      'CA',
      'Europe/London',
      'crawler',
      'go.example.com',
      'abc',
    ]),
  )
})
