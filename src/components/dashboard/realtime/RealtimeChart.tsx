import NumberFlow from '@number-flow/react'
import { MousePointerClick } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AnalysisChartBody } from '@/components/dashboard/analysis/ChartBody'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { useRealtimeCounters } from '@/hooks/use-analysis-queries'
import { getFormatLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useRealtimeStore } from '@/stores/useRealtimeStore'

export function RealtimeChart({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const timeRange = useRealtimeStore((state) => state.timeRange)
  const filters = useRealtimeStore((state) => state.filters)
  const isPaused = useRealtimeStore((state) => state.isPaused)

  const query = useRealtimeCounters(timeRange, filters, isPaused)
  const showSkeleton = query.isPending && !query.isPlaceholderData
  const hasData = query.data?.hasData ?? false
  const visits = query.data?.stats.visits ?? 0

  return (
    <Card size="sm" className={cn('h-60 lg:m-2 lg:h-56 lg:w-72 xl:w-80', className)}>
      <div className="shrink-0 space-y-2">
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
            <output className="block h-8 text-sm text-muted-foreground">
              {t('dashboard.no_data')}
            </output>
          ) : (
            <NumberFlow
              className="block h-8 text-2xl font-bold tabular-nums rtl:text-right"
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
