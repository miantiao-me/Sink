import { describe, expect, it } from 'vitest'

import {
  buildHeatmapGrid,
  buildLiveSeries,
  createHeatmapLevelMapper,
  toBarMetricData,
  toRingMetricData,
} from '@/lib/analytics/chart-data'
import { buildFilterChips, defaultDimensionView } from '@/lib/analytics/dimensions'
import { computePreviousRange, computeRangeWindow } from '@/lib/analytics/range'

import { computePercentDelta } from '../../../shared/utils/analytics-range'

describe('Stats range & visualization transforms', () => {
  it('selects hourly buckets for short ranges and daily buckets for 7d/30d', () => {
    const now = new Date(2026, 9, 20, 15, 30, 0)
    const today = computeRangeWindow('today', now, now, now)
    expect(today.unit).toBe('hour')
    expect(today.end).toBeGreaterThanOrEqual(today.start)

    const prevToday = computePreviousRange(today)
    expect(prevToday.start).toBe(today.start - (today.end - today.start) - 1)
    expect(prevToday.end).toBe(today.start - 1)

    const last7 = computeRangeWindow('last7d', now, now, now)
    expect(last7.unit).toBe('day')
    expect(last7.start).toBe(new Date(2026, 9, 13, 15, 30).getTime() / 1000)

    const last24h = computeRangeWindow('last24h', now, now, now)
    expect(last24h.unit).toBe('hour')
    expect(last24h.end - last24h.start).toBe(86_400)

    const thisWeek = computeRangeWindow('thisWeek', now, now, now)
    expect(thisWeek.start).toBe(new Date(2026, 9, 19).getTime() / 1000)

    const thisMonth = computeRangeWindow('thisMonth', now, now, now)
    expect(thisMonth.unit).toBe('day')
    expect(thisMonth.start).toBe(new Date(2026, 9, 1).getTime() / 1000)

    const last90d = computeRangeWindow('last90d', now, now, now)
    expect(last90d.unit).toBe('day')
    expect(last90d.end - last90d.start).toBeGreaterThan(80 * 86_400)

    const prev7 = computePreviousRange(last7)
    expect(prev7.end).toBe(last7.start - 1)
    expect(prev7.end - prev7.start).toBe(last7.end - last7.start)

    const customInverted = computeRangeWindow(
      'custom',
      new Date(2026, 9, 20),
      new Date(2026, 9, 10),
      now,
    )
    expect(customInverted).toEqual(today)
  })

  it('computes rounded percent deltas and omits meaningless baselines', () => {
    expect(computePercentDelta(120, 100)).toBe(20)
    expect(computePercentDelta(75, 100)).toBe(-25)
    expect(computePercentDelta(50, 50)).toBe(0)
    expect(computePercentDelta(15, 0)).toBeNull()
    expect(computePercentDelta(0, 0)).toBeNull()
  })

  it('builds a dense minute-by-minute live series from sparse views', () => {
    const now = new Date(2026, 11, 20, 15, 10, 20)
    const series = buildLiveSeries(
      [
        { time: '2026-12-20 15:08', visits: 5, visitors: 3 },
        { time: '2026-12-20 15:10', visits: 12, visitors: 8 },
      ],
      15 * 60,
      now.getTime(),
    )

    expect(series.points).toHaveLength(15)
    expect(series.latestValue).toBe(12)
    expect(series.totalVisits).toBe(17)
    expect(series.totalVisitors).toBe(11)
    expect(series.points[0].value).toBe(0)
  })

  it('builds a dense 24×7 heatmap matrix from sparse Sink rows', () => {
    const { columns, maxCount, totalVisits } = buildHeatmapGrid([
      { weekday: 1, hour: 9, visits: 12, visitors: 8 },
      { weekday: 7, hour: 23, visits: 40, visitors: 20 },
      { weekday: 9, hour: 99, visits: 5, visitors: 1 }, // ignored invalid row
    ])

    expect(columns).toHaveLength(24)
    expect(columns[9].bins[0].count).toBe(12) // Monday 09:00
    expect(columns[23].bins[6].count).toBe(40) // Sunday 23:00
    expect(columns[0].bins[0].count).toBe(0)
    expect(maxCount).toBe(40)
    expect(totalVisits).toBe(52)

    const visitorGrid = buildHeatmapGrid(
      [
        { weekday: 1, hour: 9, visits: 12, visitors: 8 },
        { weekday: 7, hour: 23, visits: 40, visitors: 20 },
      ],
      'visitors',
    )
    expect(visitorGrid.maxCount).toBe(20)
    expect(visitorGrid.totalVisits).toBe(28)

    const level = createHeatmapLevelMapper(maxCount)
    expect(level(0)).toBe(0)
    expect(level(5)).toBe(1)
    expect(level(20)).toBe(2)
    expect(level(30)).toBe(3)
    expect(level(40)).toBe(4)
  })

  it('uses share views for types, comparison views for clients and rankings for long names', () => {
    expect(defaultDimensionView('deviceType')).toBe('ring')
    expect(defaultDimensionView('browserType')).toBe('ring')
    expect(defaultDimensionView('browser')).toBe('bar')
    expect(defaultDimensionView('os')).toBe('bar')
    expect(defaultDimensionView('utm_campaign')).toBe('list')
    expect(defaultDimensionView('domain')).toBe('list')
  })

  it('maps top metrics into Bklit bar and ring series', () => {
    const rows = [
      { name: 'US', count: 60 },
      { name: 'DE', count: 40 },
    ]
    const bars = toBarMetricData(rows, 'country')
    expect(bars[0].count).toBe(60)

    const rings = toRingMetricData(rows, 'country', ['#6366f1', '#facc15'])
    expect(rings).toHaveLength(2)
    expect(rings[0].maxValue).toBe(100)
    expect(rings[0].color).toBe('#6366f1')
  })

  it('builds human-readable cross-filter chips for slug and expanded dimensions', () => {
    const chips = buildFilterChips({
      slug: 'bklit',
      country: 'US',
      referer: 'direct',
      utm_source: 'newsletter',
      device: 'iPhone',
      browserType: 'mobile',
      timezone: 'Asia/Tokyo',
    })
    expect(chips).toEqual([
      { key: 'slug', label: '/bklit' },
      { key: 'country', label: 'Country: United States' },
      { key: 'referer', label: 'Referrer: Direct' },
      { key: 'device', label: 'Device: iPhone' },
      { key: 'browserType', label: 'Browser Type: mobile' },
      { key: 'utm_source', label: 'UTM Source: newsletter' },
      { key: 'timezone', label: 'Timezone: Asia/Tokyo' },
    ])
  })
})
