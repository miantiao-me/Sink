import type { H3Event } from 'h3'
import type { FilterQuery, Query } from '../../shared/schemas/query'
import { env } from 'cloudflare:workers'
import { describe, expect, it, vi } from 'vitest'
import { links } from '../../server/database/schema'
import {
  buildCountersQuery,
  buildHeatmapQuery,
  buildMetricsQuery,
  buildViewsQuery,
} from '../../server/utils/analytics-queries'
import { compileAnalyticsQuery } from '../../server/utils/analytics-sql'
import { db, deleteStoredLinks } from '../utils'

vi.hoisted(() => {
  Object.assign(globalThis, {
    useRuntimeConfig: () => ({ dataset: 'sink', listQueryLimit: '500', adminEmails: 'admin@example.com' }),
  })
})

vi.mock('#shared/schemas/query', async () => import('../../shared/schemas/query'))

vi.mock('../../server/utils/access-log', async () => {
  const blobsMap = {
    blob1: 'slug',
    blob2: 'url',
    blob3: 'ua',
    blob4: 'ip',
    blob5: 'referer',
    blob6: 'country',
    blob7: 'region',
    blob8: 'city',
    blob9: 'timezone',
    blob10: 'language',
    blob11: 'os',
    blob12: 'browser',
    blob13: 'browserType',
    blob14: 'device',
    blob15: 'deviceType',
    blob16: 'COLO',
    blob17: 'domain',
  }
  const doublesMap = {
    double1: 'latitude',
    double2: 'longitude',
  }
  return {
    blobsMap,
    doublesMap,
    logsMap: Object.fromEntries([
      ...Object.entries(blobsMap),
      ...Object.entries(doublesMap),
    ].map(([column, name]) => [name, column])),
  }
})

const event = { context: { authMethod: 'site-token', userEmail: 'root@localhost' } } as H3Event
const filters: FilterQuery = { slug: 'abc' }

describe('analytics query builders', () => {
  it('compiles counters without a LIMIT clause and bounds unbounded queries to 90 days', async () => {
    expect(compileAnalyticsQuery(await buildCountersQuery(filters, event)))
      .toBe('select SUM(_sample_interval) as visits, ROUND(COUNT(DISTINCT blob4) * SUM(_sample_interval) / COUNT()) as visitors, ROUND(COUNT(DISTINCT blob5) * SUM(_sample_interval) / COUNT()) as referers from sink where blob1 in (\'abc\') and timestamp >= NOW() - INTERVAL \'90\' DAY')
  })

  it('preserves explicit startAt without adding the default retention window', async () => {
    const compiled = compileAnalyticsQuery(await buildCountersQuery({ ...filters, startAt: 1700000000 }, event))

    expect(compiled).toContain('timestamp >= toDateTime(1700000000)')
    expect(compiled).not.toContain('NOW() - INTERVAL')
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
    expect(compiled).toContain('1 = 0')
    expect(compiled).not.toContain('group by')
  })

  it('scopes analytics to the owned slug when links share an ID', async () => {
    const suffix = crypto.randomUUID()
    const ownSlug = `owned-${suffix}`
    const otherSlug = `other-${suffix}`
    const ownerEmail = `${suffix}@example.com`
    const id = `shared-${suffix.slice(0, 8)}`
    const url = 'https://example.com/'
    const now = Math.floor(Date.now() / 1000)
    const record = { id, url, normalizedUrl: url, createdAt: now, updatedAt: now }
    const nonAdminEvent = {
      context: { authMethod: 'access-user', userEmail: ownerEmail, cloudflare: { env } },
    } as unknown as H3Event

    await db.insert(links).values([
      { ...record, slug: ownSlug, ownerEmail },
      { ...record, slug: otherSlug, ownerEmail: 'other@example.com' },
    ])
    try {
      for (const query of [{}, { id }]) {
        const compiled = compileAnalyticsQuery(await buildCountersQuery(query, nonAdminEvent))
        expect(compiled).toContain(`index1 = '${id}' and blob1 in ('${ownSlug}')`)
        expect(compiled).not.toContain(otherSlug)
      }
    }
    finally {
      await deleteStoredLinks([ownSlug, otherSlug])
    }
  })

  it('compiles views buckets with the client timezone and no LIMIT', async () => {
    const compiled = compileAnalyticsQuery(await buildViewsQuery({ ...filters, unit: 'hour', clientTimezone: 'Asia/Shanghai' }, event))

    expect(compiled).toContain('formatDateTime(timestamp, \'%Y-%m-%d %H\', \'Asia/Shanghai\') as time')
    expect(compiled).toContain('group by time')
    expect(compiled).not.toContain('limit')
  })

  it('falls back to Etc/UTC for an unknown client timezone', async () => {
    const compiled = compileAnalyticsQuery(await buildViewsQuery({ unit: 'day', clientTimezone: 'Not/A-Zone' }, event))

    expect(compiled).toContain('\'Etc/UTC\'')
  })

  it('compiles the heatmap without a LIMIT clause', async () => {
    const compiled = compileAnalyticsQuery(await buildHeatmapQuery({ clientTimezone: 'Etc/UTC' }, event))

    expect(compiled).toContain('group by weekday, hour')
    expect(compiled).not.toContain('limit')
  })

  it('inlines the validated row limit for metrics', async () => {
    const query: Query & { type: 'browser' } = { type: 'browser', limit: 25 }
    const compiled = compileAnalyticsQuery(await buildMetricsQuery(query, event))

    expect(compiled).toContain('group by name order by count desc limit 25')
  })

  it('groups metrics by domain using blob17', async () => {
    const compiled = compileAnalyticsQuery(await buildMetricsQuery({ type: 'domain', domain: 'go.example.com', limit: 10 }, event))

    expect(compiled).toBe('select blob17 as name, SUM(_sample_interval) as count from sink where blob17 in (\'go.example.com\') and timestamp >= NOW() - INTERVAL \'90\' DAY group by name order by count desc limit 10')
  })

  it('bounds unbounded queries to the 90-day retention window without parameters', async () => {
    for (const compiled of [
      compileAnalyticsQuery(await buildCountersQuery({}, event)),
      compileAnalyticsQuery(await buildViewsQuery({ unit: 'minute', clientTimezone: 'Etc/UTC' }, event)),
      compileAnalyticsQuery(await buildHeatmapQuery({ clientTimezone: 'Etc/UTC' }, event)),
    ]) {
      expect(compiled).toContain('from sink where timestamp >= NOW() - INTERVAL \'90\' DAY')
      expect(compiled).not.toContain('?')
    }
  })
})
