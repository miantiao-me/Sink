import { addDays, addHours, format, startOfDay, startOfHour } from 'date-fns'

import { getFormatLocale } from '#shared/config/locales'
import type { ViewDataPoint } from '#shared/types/metrics'
import { analyticsRange, type SHORT_WINDOWS } from '#shared/utils/analytics-range'

export type StatsWindow = (typeof SHORT_WINDOWS)[number]

interface StatsRange {
  startAt: number
  endAt: number
  unit: 'hour' | 'day'
}

export interface SparklinePoint {
  key: string
  label: string
  visits: number
  visitors: number
}

export function getClientTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Etc/UTC'
}

export function getStatsRange(window: StatsWindow, nowMs = Date.now()): StatsRange {
  return {
    ...analyticsRange(`last-${window}`, new Date(nowMs)),
    unit: window === '24h' ? 'hour' : 'day',
  }
}

/**
 * Expands sparse `/api/stats/views` buckets into a contiguous series using calendar-aware
 * steps so DST boundaries and quiet periods stay aligned on the sparkline axis.
 */
export function fillTrendSeries(
  points: ViewDataPoint[],
  range: StatsRange,
  locale = 'en',
): SparklinePoint[] {
  const lookup = new Map(
    points.map((point) => [
      point.time.trim(),
      { visits: Number(point.visits) || 0, visitors: Number(point.visitors) || 0 },
    ]),
  )

  const isDay = range.unit === 'day'
  const keyFormat = isDay ? 'yyyy-MM-dd' : 'yyyy-MM-dd HH'
  const labelFormatter = new Intl.DateTimeFormat(
    getFormatLocale(locale),
    isDay ? { month: 'short', day: 'numeric' } : { hour: '2-digit', minute: '2-digit' },
  )

  const startDate = new Date(range.startAt * 1000)
  let cursor = isDay ? startOfDay(startDate) : startOfHour(startDate)
  const endMs = range.endAt * 1000
  const maxPoints = isDay ? 32 : 26
  const series: SparklinePoint[] = []

  while (cursor.getTime() <= endMs && series.length < maxPoints) {
    const key = format(cursor, keyFormat)
    const entry = lookup.get(key)
    series.push({
      key,
      label: labelFormatter.format(cursor),
      visits: entry?.visits ?? 0,
      visitors: entry?.visitors ?? 0,
    })
    cursor = isDay ? addDays(cursor, 1) : addHours(cursor, 1)
  }

  return series
}

export { formatNumber as formatNumberCount } from '#shared/utils/number'

export function formatShortDate(unixSeconds: number, locale = 'en'): string {
  const date = new Date(unixSeconds * 1000)
  return new Intl.DateTimeFormat(getFormatLocale(locale), {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  }).format(date)
}
