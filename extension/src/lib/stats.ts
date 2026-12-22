import { addDays, addHours, format, startOfDay, startOfHour, subDays, subHours } from 'date-fns'

import type { ViewDataPoint } from '#shared/types/metrics'

export type StatsWindow = '24h' | '7d' | '30d'

export interface StatsRange {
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
  const now = new Date(nowMs)
  const endAt = Math.floor(nowMs / 1000)

  switch (window) {
    case '24h':
      return { startAt: Math.floor(subHours(now, 24).getTime() / 1000), endAt, unit: 'hour' }
    case '30d':
      return { startAt: Math.floor(subDays(now, 30).getTime() / 1000), endAt, unit: 'day' }
    case '7d':
      return { startAt: Math.floor(subDays(now, 7).getTime() / 1000), endAt, unit: 'day' }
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
    locale,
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

export function formatNumberCount(value: number, locale = 'en'): string {
  return new Intl.NumberFormat(locale).format(value)
}

export function formatRelativeDate(unixSeconds: number, locale = 'en'): string {
  const date = new Date(unixSeconds * 1000)
  return new Intl.DateTimeFormat(locale, {
    month: 'short',
    day: 'numeric',
    year: date.getFullYear() !== new Date().getFullYear() ? 'numeric' : undefined,
  }).format(date)
}
