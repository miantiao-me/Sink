import { LoaderCircle } from 'lucide-react'
import { lazy, Suspense, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import type { MetricField } from '#shared/schemas/analytics'
import { metricTotal } from '#shared/utils/analytics-range'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { useAnalysisCounters, useAnalysisMetrics } from '@/hooks/use-analysis-queries'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { MetricItem } from '@/types'

import { MetricChartView, MetricCardSkeleton, type MetricViewMode } from './MetricCardViews'
import { MetricDetailsDialog, MetricFooterSkeleton } from './MetricDetailsDialog'
import { MetricRanking } from './MetricRanking'

const MetricTreemap = lazy(() => import('./MetricTreemap'))

export interface MetricCardProps {
  type: MetricField
  name: string
  linkId?: string
  viewMode: MetricViewMode
}

export function MetricCard({ type, name, linkId, viewMode }: MetricCardProps) {
  const { t } = useTranslation()
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)

  const query = useAnalysisMetrics(type, dateRange, filters, { linkId })

  const referrers = type === 'referer'
  const counters = useAnalysisCounters(dateRange, filters, linkId, { enabled: referrers })
  const visits = referrers ? counters.data?.visits : undefined

  const { metrics, totalCount } = useMemo(() => {
    const raw = query.data ?? []
    const total = metricTotal(type, raw, visits)
    const denominator = referrers ? visits : total
    const computed: MetricItem[] = raw.map((item) => ({
      ...item,
      count: Number(item.count),
      percent: denominator ? (Number(item.count) / denominator) * 100 : undefined,
    }))
    return { metrics: computed, totalCount: total }
  }, [query.data, referrers, visits, type])

  const hasMore = viewMode !== 'list' && (viewMode === 'treemap' || metrics.length > 5)
  const showInitialSkeleton = query.isPending && !query.isPlaceholderData
  return (
    <Card
      size="sm"
      className={cn(
        'h-full min-h-0 transition-opacity motion-reduce:transition-none',
        query.isFetching && !showInitialSkeleton ? 'opacity-60' : 'opacity-100',
      )}
      aria-busy={query.isFetching}
    >
      {query.isError ? (
        <CardContent
          className="flex min-h-40 flex-1 flex-col items-center justify-center gap-2 text-sm text-destructive"
          role="alert"
        >
          <span>{t('dashboard.stats_error')}</span>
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
        </CardContent>
      ) : showInitialSkeleton ? (
        viewMode === 'list' ? (
          <MetricRanking type={type} title={name} />
        ) : (
          <>
            <MetricCardSkeleton viewMode={viewMode} />
            <MetricFooterSkeleton />
          </>
        )
      ) : metrics.length > 0 ? (
        <>
          {viewMode === 'list' ? (
            <MetricRanking type={type} title={name} items={metrics} />
          ) : viewMode === 'treemap' ? (
            <Suspense fallback={<MetricCardSkeleton viewMode={viewMode} />}>
              <MetricTreemap type={type} name={name} items={metrics} />
            </Suspense>
          ) : (
            <MetricChartView
              items={metrics}
              viewMode={viewMode}
              totalCount={totalCount}
              type={type}
            />
          )}

          {hasMore ? (
            <CardFooter>
              <MetricDetailsDialog title={name} metrics={metrics} type={type} />
            </CardFooter>
          ) : null}
        </>
      ) : query.isFetching ? (
        <CardContent className="flex min-h-40 flex-1 items-center justify-center text-sm text-muted-foreground">
          <output className="inline-flex items-center">
            <LoaderCircle className="size-5 motion-safe:animate-spin" aria-hidden="true" />
            <span className="sr-only">{t('dashboard.loading')}</span>
          </output>
        </CardContent>
      ) : (
        <CardContent className="flex min-h-40 flex-1 items-center justify-center text-sm text-muted-foreground">
          <output>{t('dashboard.no_data')}</output>
        </CardContent>
      )}
    </Card>
  )
}
