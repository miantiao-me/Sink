import { BarChart3, CircleDot, List, LoaderCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { useAnalysisMetrics } from '@/hooks/use-analysis-queries'
import { cn } from '@/lib/utils'
import {
  ANALYSIS_DIMENSION_FILTER_KEYS,
  type AnalysisDimensionFilterKey,
  useAnalysisStore,
} from '@/stores/useAnalysisStore'
import type { MetricItem } from '@/types'

import { MetricBarView, MetricCardSkeleton, MetricRingView } from './MetricCardViews'
import { MetricDetailsDialog } from './MetricDetailsDialog'
import { MetricsList } from './MetricsList'

type MetricViewMode = 'list' | 'bar' | 'ring'

const FILTERABLE_DIMENSIONS = new Set<string>(ANALYSIS_DIMENSION_FILTER_KEYS)

const VIEW_OPTIONS = [
  { id: 'list', icon: List, labelKey: 'dashboard.view_list' },
  { id: 'bar', icon: BarChart3, labelKey: 'dashboard.view_bar' },
  { id: 'ring', icon: CircleDot, labelKey: 'dashboard.view_ring' },
] as const

export interface MetricCardProps {
  type: string
  name: string
  linkId?: string
  className?: string
}

export function MetricCard({ type, name, linkId, className }: MetricCardProps) {
  const { t } = useTranslation()
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)
  const updateFilter = useAnalysisStore((state) => state.updateFilter)
  const [viewMode, setViewMode] = useState<MetricViewMode>('list')

  const query = useAnalysisMetrics(type, dateRange, filters, { linkId })

  const { metrics, totalCount } = useMemo(() => {
    const raw = query.data ?? []
    const total = raw.reduce((acc, cur) => acc + Number(cur.count), 0)
    const computed: MetricItem[] = raw.map((item) => ({
      ...item,
      count: Number(item.count),
      percent:
        total > 0
          ? Math.floor((Number(item.count) / total) * 100) || (Number(item.count) ? 1 : 0)
          : 0,
    }))
    return { metrics: computed, totalCount: total }
  }, [query.data])

  const top10 = useMemo(() => metrics.slice(0, 10), [metrics])
  const top5 = useMemo(() => metrics.slice(0, 5), [metrics])
  const showInitialSkeleton = query.isPending && !query.isPlaceholderData
  const canFilter = FILTERABLE_DIMENSIONS.has(type) || type === 'domain'

  const handleSelectItem = (rawName: string) => {
    if (!canFilter) return
    if (type === 'domain') {
      if (rawName) updateFilter('domain', rawName)
      return
    }
    const key = type as AnalysisDimensionFilterKey
    if (rawName || key === 'utm_source' || key === 'utm_campaign') {
      updateFilter(key, rawName)
    }
  }

  return (
    <Card
      size="sm"
      className={cn(
        'min-h-0 transition-opacity motion-reduce:transition-none',
        query.isFetching && !showInitialSkeleton ? 'opacity-60' : 'opacity-100',
        className,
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
        <MetricCardSkeleton />
      ) : metrics.length > 0 ? (
        <>
          <div className="flex items-center justify-between border-b px-4 py-2">
            <span className="truncate text-xs font-medium text-muted-foreground">{name}</span>
            <div className="inline-flex items-center gap-0.5 rounded-md bg-muted p-0.5">
              {VIEW_OPTIONS.map((option) => {
                const Icon = option.icon
                const active = viewMode === option.id
                return (
                  <Button
                    key={option.id}
                    type="button"
                    size="icon-xs"
                    variant={active ? 'secondary' : 'ghost'}
                    aria-label={`${name}: ${t(option.labelKey)}`}
                    aria-pressed={active}
                    className={cn(active && 'bg-background shadow-xs')}
                    onClick={() => setViewMode(option.id)}
                  >
                    <Icon className="size-3.5" aria-hidden="true" />
                  </Button>
                )
              })}
            </div>
          </div>

          {viewMode === 'list' ? (
            <MetricsList metrics={top10} type={type} viewportHeight={292} />
          ) : viewMode === 'bar' ? (
            <MetricBarView
              items={top5}
              type={type}
              canFilter={canFilter}
              onSelect={handleSelectItem}
            />
          ) : (
            <MetricRingView
              items={top5}
              totalCount={totalCount}
              type={type}
              canFilter={canFilter}
              onSelect={handleSelectItem}
            />
          )}

          {metrics.length > 10 ? (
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
