import type { HeatmapColumn, LiveLinePoint, RingData } from '@/components/charts'

import type { HeatmapRow, MetricRow, StatsDimension, ViewDataPoint } from '../api/types'
import { formatDimensionName, parseStatsTime } from '../formatters'
import { t, type AppMessageKey } from '../i18n'

const WEEKDAY_KEYS: readonly AppMessageKey[] = [
  'time.weekday.mon',
  'time.weekday.tue',
  'time.weekday.wed',
  'time.weekday.thu',
  'time.weekday.fri',
  'time.weekday.sat',
  'time.weekday.sun',
]

export function getWeekdaysMon(): string[] {
  return WEEKDAY_KEYS.map((key) => t(key))
}

/**
 * Maps minute-bucketed `/api/stats/views?unit=minute` rows into a dense
 * streaming series for Bklit `LiveLineChart`.
 */
export function buildLiveSeries(
  views: ViewDataPoint[],
  windowSeconds: number,
  nowMs = Date.now(),
): {
  points: LiveLinePoint[]
  latestValue: number
  totalVisits: number
  totalVisitors: number
} {
  const bucketLookup = new Map<number, { visits: number; visitors: number }>()
  let totalVisits = 0
  let totalVisitors = 0

  for (const row of views) {
    const parsed = parseStatsTime(row.time)
    if (!parsed) continue
    const minuteSec = Math.floor(parsed.getTime() / 60_000) * 60
    const prev = bucketLookup.get(minuteSec)
    bucketLookup.set(minuteSec, {
      visits: (prev?.visits ?? 0) + row.visits,
      visitors: (prev?.visitors ?? 0) + row.visitors,
    })
    totalVisits += row.visits
    totalVisitors += row.visitors
  }

  const endMinuteSec = Math.floor(nowMs / 60_000) * 60
  const totalMinutes = Math.max(5, Math.ceil(windowSeconds / 60))
  const startMinuteSec = endMinuteSec - (totalMinutes - 1) * 60

  const points: LiveLinePoint[] = []
  for (let t = startMinuteSec; t <= endMinuteSec; t += 60) {
    points.push({
      time: t,
      value: bucketLookup.get(t)?.visits ?? 0,
    })
  }

  const latestValue = points.at(-1)?.value ?? 0
  return { points, latestValue, totalVisits, totalVisitors }
}

/**
 * Maps Sink `/api/stats/heatmap` rows (weekday 1=Mon..7=Sun, hour 0..23)
 * into Bklit HeatmapChart's 24-column × 7-row structure.
 */
export function buildHeatmapGrid(
  rows: HeatmapRow[],
  metric: 'visits' | 'visitors' = 'visits',
): {
  columns: HeatmapColumn[]
  maxCount: number
  totalVisits: number
} {
  const lookup = new Map<string, number>()
  let maxCount = 0
  let totalVisits = 0

  for (const row of rows) {
    if (row.weekday < 1 || row.weekday > 7) continue
    if (row.hour < 0 || row.hour > 23) continue
    const key = `${row.weekday}-${row.hour}`
    const prev = lookup.get(key) ?? 0
    const delta = row[metric]
    const next = prev + delta
    lookup.set(key, next)
    totalVisits += delta
    if (next > maxCount) maxCount = next
  }

  // Reference Monday: 2026-01-05 (local time) so tooltip formats weekday & hour cleanly.
  const columns: HeatmapColumn[] = []
  for (let hour = 0; hour < 24; hour += 1) {
    const bins = []
    for (let dayIdx = 0; dayIdx < 7; dayIdx += 1) {
      const weekday = dayIdx + 1
      const count = lookup.get(`${weekday}-${hour}`) ?? 0
      const date = new Date(2026, 0, 5 + dayIdx, hour, 0, 0, 0)
      bins.push({ bin: dayIdx, count, date })
    }
    columns.push({ bin: hour, bins })
  }

  return { columns, maxCount, totalVisits }
}

export function createHeatmapLevelMapper(maxCount: number): (count: number) => number {
  if (maxCount <= 0) return () => 0
  return (count: number) => {
    if (count <= 0) return 0
    const ratio = count / maxCount
    if (ratio <= 0.25) return 1
    if (ratio <= 0.5) return 2
    if (ratio <= 0.75) return 3
    return 4
  }
}

export interface BarMetricDatum extends Record<string, unknown> {
  name: string
  fullName: string
  rawName: string
  count: number
}

export function toBarMetricData(rows: MetricRow[], dimension: StatsDimension): BarMetricDatum[] {
  return rows.slice(0, 6).map((row) => {
    const fullName = formatDimensionName(row.name, dimension)
    const shortLabel = fullName.length > 9 ? `${fullName.slice(0, 8)}…` : fullName
    return {
      name: shortLabel,
      fullName,
      rawName: row.name,
      count: row.count,
    }
  })
}

export interface RingMetricDatum extends RingData {
  rawName: string
}

export function toRingMetricData(
  rows: MetricRow[],
  dimension: StatsDimension,
  seriesColors: readonly string[],
  total = rows.reduce((sum, r) => sum + r.count, 0),
): RingMetricDatum[] {
  const top = rows.slice(0, 5)
  const maxValue = Math.max(total, 1)

  return top.map((row, index) => ({
    label: formatDimensionName(row.name, dimension),
    rawName: row.name,
    value: row.count,
    maxValue,
    color: seriesColors[index % seriesColors.length],
  }))
}
