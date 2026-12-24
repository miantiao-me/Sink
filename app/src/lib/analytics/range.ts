import {
  analyticsRange,
  analyticsUnit,
  computePreviousRange as previousRange,
  type AnalysisDatePreset,
} from '../../../../shared/utils/analytics-range'
import type { StatsBucket, StatsRangePreset } from '../api/types'

export interface RangeWindow {
  start: number
  end: number
  unit: StatsBucket
}

const PRESETS = {
  today: 'today',
  last24h: 'last-24h',
  thisWeek: 'this-week',
  last7d: 'last-7d',
  thisMonth: 'this-month',
  last30d: 'last-30d',
  last90d: 'last-90d',
} satisfies Record<Exclude<StatsRangePreset, 'custom'>, AnalysisDatePreset>

export function computeRangeWindow(
  preset: StatsRangePreset,
  customStart: Date,
  customEnd: Date,
  now = new Date(),
): RangeWindow {
  if (preset !== 'custom') {
    const { startAt: start, endAt: end } = analyticsRange(PRESETS[preset], now)
    return { start, end, unit: analyticsUnit(start, end) }
  }
  const start = Math.floor(new Date(customStart).setHours(0, 0, 0, 0) / 1000)
  const lastDay = new Date(Math.max(start * 1000, customEnd.getTime()))
  const endOfDay = Math.floor(lastDay.setHours(23, 59, 59, 0) / 1000)
  const nowSec = Math.floor(now.getTime() / 1000)
  const end = start <= nowSec ? Math.min(nowSec, endOfDay) : endOfDay
  return { start, end, unit: analyticsUnit(start, end) }
}

export function computePreviousRange(range: RangeWindow) {
  const { startAt: start, endAt: end } = previousRange(
    { startAt: range.start, endAt: range.end },
    range.end,
  )
  return { start, end }
}
