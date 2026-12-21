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

export function useAnalysisCounters(
  { startAt, endAt }: UnixRange,
  filters: AnalysisFilters,
  linkId?: string,
) {
  return useQuery({
    queryKey: ['stats-counters', linkId ?? null, startAt, endAt, filters],
    enabled: Boolean(startAt && endAt),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ data: CounterData[] }>('/api/stats/counters', {
        signal,
        query: {
          ...filters,
          ...(linkId ? { id: linkId } : {}),
          startAt,
          endAt,
        },
      })
      return result.data?.[0] ?? EMPTY_COUNTERS
    },
  })
}
