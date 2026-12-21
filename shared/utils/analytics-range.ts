/**
 * Shared analytics date range comparison helpers used across Web and Mobile App.
 */

export interface UnixRange {
  startAt: number
  endAt: number
}

/**
 * Computes the matching comparison window immediately preceding `range`.
 * For "today" ranges where `endAt` extends into the future (end of day),
 * caps comparison span to elapsed seconds so "half of today" compares fairly
 * against the same elapsed slice of yesterday rather than all of yesterday.
 */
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
