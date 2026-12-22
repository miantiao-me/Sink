import NumberFlow from '@number-flow/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { MousePointerClick } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnalysisChartBody } from '@/components/dashboard/analysis/ChartBody'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api'
import { getFormatLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useRealtimeStore } from '@/stores/useRealtimeStore'
import type { CounterData } from '@/types'

const EMPTY_COUNTERS: CounterData = { visits: 0, visitors: 0, referers: 0 }

export function RealtimeChart({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const timeRange = useRealtimeStore((state) => state.timeRange)
  const filters = useRealtimeStore((state) => state.filters)
  const isPaused = useRealtimeStore((state) => state.isPaused)

  const query = useQuery({
    queryKey: ['realtime-counters', timeRange.startAt, timeRange.endAt, filters],
    enabled: !isPaused && timeRange.startAt > 0,
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ data: CounterData[] }>('/api/stats/counters', {
        signal,
        query: {
          ...filters,
          startAt: timeRange.startAt,
          endAt: timeRange.endAt,
        },
      })
      return {
        hasData: Boolean(result.data?.length),
        stats: result.data?.[0] ?? EMPTY_COUNTERS,
      }
    },
  })

  const showSkeleton = query.isPending && !query.isPlaceholderData
  const hasData = query.data?.hasData ?? false
  const visits = query.data?.stats.visits ?? 0

  return (
    <Card size="sm" className={cn('h-72 lg:m-2 lg:w-80', className)}>
      <div className="h-24">
        <CardHeader className="flex flex-row items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-medium">
            <span
              aria-hidden="true"
              className={cn(
                'inline-flex size-1.5 rounded-full',
                isPaused ? 'bg-muted-foreground' : 'bg-success motion-safe:animate-pulse',
              )}
            />
            {t('dashboard.visits')}
          </h2>
          <MousePointerClick aria-hidden="true" className="size-4 text-muted-foreground" />
        </CardHeader>
        <CardContent>
          {showSkeleton ? (
            <output aria-busy="true" className="block">
              <Skeleton className="h-8 w-20" aria-hidden="true" />
              <span className="sr-only">{t('dashboard.loading')}</span>
            </output>
          ) : query.isError ? (
            <div className="flex items-center gap-1 text-sm text-destructive" role="alert">
              {t('dashboard.realtime.stats_error')}
              <Button
                type="button"
                variant="link"
                size="sm"
                className="text-destructive"
                onClick={() => {
                  void query.refetch()
                }}
              >
                {t('common.try_again')}
              </Button>
            </div>
          ) : !hasData ? (
            <output className="text-sm text-muted-foreground">{t('dashboard.no_data')}</output>
          ) : (
            <NumberFlow
              className="text-2xl font-bold tabular-nums"
              value={visits}
              locales={getFormatLocale(i18n.language)}
              aria-live="polite"
            />
          )}
        </CardContent>
      </div>
      <CardContent className="min-h-0 flex-1">
        <AnalysisChartBody
          className="size-full"
          mode="simple"
          chartType="bar"
          startAt={timeRange.startAt}
          endAt={timeRange.endAt}
          filters={filters}
          isPaused={isPaused}
        />
      </CardContent>
    </Card>
  )
}
