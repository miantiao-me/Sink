export const SHORT_WINDOWS = ['24h', '7d', '30d'] as const
export interface UnixRange {
  startAt: number
  endAt: number
}

/** Compare against the immediately preceding interval, excluding future time. */
export function computePreviousRange(
  range: UnixRange,
  nowUnix = Math.floor(Date.now() / 1000),
): UnixRange {
  const effectiveEnd = Math.min(range.endAt, nowUnix)
  const duration = Math.max(60, effectiveEnd - range.startAt)
  const prevEnd = range.startAt - 1
  return {
    startAt: prevEnd - duration,
    endAt: prevEnd,
  }
}

/**
 * Returns the rounded percentage delta between `current` and `previous`,
 * or `null` when no meaningful baseline exists (previous <= 0).
 */
export function computePercentDelta(current: number, previous: number): number | null {
  if (!Number.isFinite(current) || !Number.isFinite(previous) || previous <= 0) return null
  return Math.round(((current - previous) / previous) * 100)
}

export const ANALYSIS_DATE_PRESETS = [
  'today',
  'last-24h',
  'this-week',
  'last-7d',
  'this-month',
  'last-30d',
  'last-90d',
] as const

export type AnalysisDatePreset = (typeof ANALYSIS_DATE_PRESETS)[number]

export function analyticsRange(preset: AnalysisDatePreset, now = new Date()): UnixRange {
  const endAt = Math.floor(now.getTime() / 1000)
  if (preset === 'last-24h') return { startAt: endAt - 86400, endAt }
  const start = new Date(now)
  if (preset === 'today' || preset === 'this-week' || preset === 'this-month') {
    start.setHours(0, 0, 0, 0)
    if (preset === 'this-week') start.setDate(start.getDate() - ((start.getDay() + 6) % 7))
    if (preset === 'this-month') start.setDate(1)
  } else {
    // Keep local wall time across daylight-saving transitions.
    const days = { 'last-7d': 7, 'last-30d': 30, 'last-90d': 90 }[preset]
    start.setDate(start.getDate() - days)
  }
  return { startAt: Math.floor(start.getTime() / 1000), endAt }
}

export function analyticsUnit(startAt: number, endAt: number) {
  if (startAt && endAt && endAt - startAt <= 3600) return 'minute'
  if (startAt && endAt && endAt - startAt <= 86400) return 'hour'
  return 'day'
}

export function metricTotal(type: string, rows: readonly { count: number }[], visits?: number) {
  if (type === 'referer' && visits !== undefined) return visits
  return rows.reduce((sum, row) => sum + Number(row.count), 0)
}
