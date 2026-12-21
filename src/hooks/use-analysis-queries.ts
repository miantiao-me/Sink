import { keepPreviousData, useQuery } from '@tanstack/react-query'

import type { UnixRange } from '#shared/utils/analytics-range'
import { apiFetch } from '@/lib/api'
import { getTimeZone } from '@/lib/time'
import type { AnalysisFilters } from '@/stores/useAnalysisStore'
import type { CounterData, ViewDataPoint } from '@/types'

export const EMPTY_COUNTERS: CounterData = {
  visits: 0,
  visitors: 0,
  referers: 0,
}

export interface RawMetricRow {
  name: string
  count: number
}

const ONE_HOUR = 60 * 60
const ONE_DAY = 24 * 60 * 60

function getUnit(startAt: number, endAt: number): 'minute' | 'hour' | 'day' {
  if (startAt && endAt && endAt - startAt <= ONE_HOUR) return 'minute'
  if (startAt && endAt && endAt - startAt <= ONE_DAY) return 'hour'
  return 'day'
}

export function useAnalysisViews(
  { startAt, endAt }: UnixRange,
  filters: AnalysisFilters,
  linkId?: string,
  isPaused = false,
) {
  const unit = getUnit(startAt, endAt)

  const query = useQuery({
    queryKey: ['stats-views', linkId ?? null, unit, startAt, endAt, filters],
    enabled: !isPaused && Boolean(startAt && endAt),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ data: ViewDataPoint[] }>('/api/stats/views', {
        signal,
        query: {
          ...filters,
          ...(linkId ? { id: linkId } : {}),
          unit,
          clientTimezone: getTimeZone(),
          startAt,
          endAt,
        },
      })
      return (result.data ?? []).map((item) => ({
        ...item,
        visits: Number(item.visits),
        visitors: Number(item.visitors),
      }))
    },
  })

  return { query, unit }
}

async function fetchCounterRows(
  { startAt, endAt }: UnixRange,
  filters: AnalysisFilters,
  signal: AbortSignal,
  linkId?: string,
): Promise<CounterData[]> {
  const result = await apiFetch<{ data: CounterData[] }>('/api/stats/counters', {
    signal,
    query: {
      ...filters,
      ...(linkId ? { id: linkId } : {}),
      startAt,
      endAt,
    },
  })
  return result.data ?? []
}

export function useAnalysisCounters(
  range: UnixRange,
  filters: AnalysisFilters,
  linkId?: string,
  options: { enabled?: boolean } = {},
) {
  const { startAt, endAt } = range
  return useQuery({
    queryKey: ['stats-counters', linkId ?? null, startAt, endAt, filters],
    enabled: (options.enabled ?? true) && Boolean(startAt && endAt),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const rows = await fetchCounterRows(range, filters, signal, linkId)
      return rows[0] ?? EMPTY_COUNTERS
    },
  })
}

export function useRealtimeCounters(range: UnixRange, filters: AnalysisFilters, isPaused: boolean) {
  const { startAt, endAt } = range
  return useQuery({
    queryKey: ['realtime-counters', startAt, endAt, filters],
    enabled: !isPaused && startAt > 0,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const rows = await fetchCounterRows(range, filters, signal)
      return {
        hasData: rows.length > 0,
        stats: rows[0] ?? EMPTY_COUNTERS,
      }
    },
  })
}

export function useAnalysisMetrics(
  type: string,
  { startAt, endAt }: UnixRange,
  filters: AnalysisFilters,
  options: { linkId?: string; enabled?: boolean; queryKeyPrefix?: string } = {},
) {
  const { linkId, enabled = true, queryKeyPrefix = 'stats-metrics' } = options
  return useQuery({
    queryKey: [queryKeyPrefix, type, linkId ?? null, startAt, endAt, filters],
    enabled: enabled && Boolean(startAt && endAt),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ data: RawMetricRow[] }>('/api/stats/metrics', {
        signal,
        query: {
          ...filters,
          type,
          ...(linkId ? { id: linkId } : {}),
          startAt,
          endAt,
        },
      })
      return Array.isArray(result.data) ? result.data : []
    },
  })
}
