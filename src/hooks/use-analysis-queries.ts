import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { analyticsUnit, type UnixRange } from '#shared/utils/analytics-range'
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

export const ANALYSIS_METRIC_GROUPS = {
  location: ['country', 'region', 'city'],
  referer: ['referer', 'utm_source', 'utm_campaign'],
  time: ['language', 'timezone'],
  device: ['deviceType', 'device'],
  browser: ['os', 'browser', 'browserType'],
} as const

const INITIAL_METRIC_TYPES = Object.values(ANALYSIS_METRIC_GROUPS).map(([type]) => type)
const INITIAL_METRIC_QUERY = INITIAL_METRIC_TYPES.join(',')

type MetricRowsByType = Record<string, RawMetricRow[] | null>

export function useAnalysisViews(
  { startAt, endAt }: UnixRange,
  filters: AnalysisFilters,
  linkId?: string,
  isPaused = false,
) {
  const unit = analyticsUnit(startAt, endAt)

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
  const useBatch =
    queryKeyPrefix === 'stats-metrics' && INITIAL_METRIC_TYPES.some((initial) => initial === type)
  return useQuery({
    queryKey: [
      queryKeyPrefix,
      useBatch ? INITIAL_METRIC_QUERY : type,
      linkId ?? null,
      startAt,
      endAt,
      filters,
    ],
    enabled: enabled && Boolean(startAt && endAt),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }): Promise<MetricRowsByType> => {
      const query = { ...filters, ...(linkId ? { id: linkId } : {}), startAt, endAt }
      if (useBatch) {
        const result = await apiFetch<{ data: MetricRowsByType }>('/api/stats/metrics/batch', {
          signal,
          query: { ...query, types: INITIAL_METRIC_QUERY },
        })
        return result.data
      }
      const result = await apiFetch<{ data: RawMetricRow[] }>('/api/stats/metrics', {
        signal,
        query: { ...query, type },
      })
      return { [type]: Array.isArray(result.data) ? result.data : [] }
    },
    select: (rows) => {
      const result = rows[type]
      if (result === null) throw new Error('Analytics query failed')
      return result ?? []
    },
  })
}
