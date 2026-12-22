import { describe, expect, it } from 'vite-plus/test'

import { fillTrendSeries, getStatsRange } from '~/lib/stats'

describe('extension stats helpers', () => {
  it('computes expected bucket units for each stats window', () => {
    const fixedNow = new Date('2026-12-21T12:00:00Z').getTime()
    expect(getStatsRange('24h', fixedNow).unit).toBe('hour')
    expect(getStatsRange('7d', fixedNow).unit).toBe('day')
    expect(getStatsRange('30d', fixedNow).unit).toBe('day')

    const range7d = getStatsRange('7d', fixedNow)
    expect(range7d.endAt - range7d.startAt).toBe(7 * 86_400)
  })

  it('fills sparse daily buckets into a contiguous series', () => {
    const fixedNow = new Date(2026, 11, 21, 15, 0, 0).getTime()
    const range = getStatsRange('7d', fixedNow)
    const series = fillTrendSeries(
      [
        { time: '2026-12-16', visits: 12, visitors: 9 },
        { time: '2026-12-21', visits: 4, visitors: 3 },
      ],
      range,
      'en-US',
    )

    expect(series.length).toBe(8)
    expect(series.find((point) => point.key === '2026-12-16')?.visits).toBe(12)
    expect(series.find((point) => point.key === '2026-12-17')?.visits).toBe(0)
    expect(series.find((point) => point.key === '2026-12-21')?.visits).toBe(4)
  })
})
