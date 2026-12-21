import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { BarChart3, CircleDot, List, LoaderCircle } from 'lucide-react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { getFlag } from '#shared/utils/flag'
import { Bar } from '@/components/charts/bar'
import { BarChart } from '@/components/charts/bar-chart'
import { Ring } from '@/components/charts/ring'
import { RingCenter } from '@/components/charts/ring-center'
import { RingChart } from '@/components/charts/ring-chart'
import { ChartTooltip } from '@/components/charts/tooltip'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api'
import { getLanguageName, getRegionName } from '@/lib/intl'
import { formatNumber } from '@/lib/number'
import { cn } from '@/lib/utils'
import {
  ANALYSIS_DIMENSION_FILTER_KEYS,
  type AnalysisDimensionFilterKey,
  useAnalysisStore,
} from '@/stores/useAnalysisStore'
import type { MetricItem } from '@/types'

import { MetricDetailsDialog } from './MetricDetailsDialog'
import { MetricsList } from './MetricsList'

interface RawMetricData {
  name: string
  count: number
}

type MetricViewMode = 'list' | 'bar' | 'ring'

const CHART_PALETTE_VARS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
] as const

const FILTERABLE_DIMENSIONS = new Set<string>(ANALYSIS_DIMENSION_FILTER_KEYS)

function formatMetricLabel(name: string, type: string, locale: string, emptyLabel: string): string {
  if (!name) return emptyLabel
  if (type === 'country') return `${getFlag(name)} ${getRegionName(name, locale)}`.trim()
  if (type === 'language') return getLanguageName(name, locale)
  return name
}

export interface MetricCardProps {
  type: string
  name: string
  linkId?: string
  className?: string
}

export function MetricCard({ type, name, linkId, className }: MetricCardProps) {
  const { t, i18n } = useTranslation()
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)
  const updateFilter = useAnalysisStore((state) => state.updateFilter)
  const [viewMode, setViewMode] = useState<MetricViewMode>('list')
  const [hoveredRingIndex, setHoveredRingIndex] = useState<number | null>(null)

  const query = useQuery({
    queryKey: ['stats-metrics', type, linkId ?? null, dateRange.startAt, dateRange.endAt, filters],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ data: RawMetricData[] }>('/api/stats/metrics', {
        signal,
        query: {
          ...filters,
          type,
          ...(linkId ? { id: linkId } : {}),
          startAt: dateRange.startAt,
          endAt: dateRange.endAt,
        },
      })
      return Array.isArray(result.data) ? result.data : []
    },
  })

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

  const barData = useMemo(
    () =>
      top5.map((item) => ({
        label: formatMetricLabel(item.name, type, i18n.language, t('dashboard.none')),
        rawName: item.name,
        count: item.count,
      })),
    [top5, type, i18n.language, t],
  )

  const ringData = useMemo(() => {
    const maxVal = Math.max(totalCount, 1)
    return top5.map((item, idx) => ({
      label: formatMetricLabel(item.name, type, i18n.language, t('dashboard.none')),
      rawName: item.name,
      value: item.count,
      maxValue: maxVal,
      color: CHART_PALETTE_VARS[idx % CHART_PALETTE_VARS.length],
    }))
  }, [top5, totalCount, type, i18n.language, t])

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
          <span>{t('dashboard.realtime.stats_error')}</span>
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
        <>
          <div className="h-[364px] overflow-hidden">
            <div className="flex h-12 items-center justify-between px-4">
              <Skeleton className="h-4 w-32 rounded-full" />
              <Skeleton className="h-4 w-20 rounded-full" />
            </div>
            <div className="h-[316px] overflow-hidden">
              {Array.from({ length: 7 }, (_, index) => (
                <div key={index} className="space-y-2 border-b px-4 py-2">
                  <div className="flex items-center justify-between gap-3">
                    <Skeleton className="h-4 w-2/5" />
                    <Skeleton className="h-4 w-20 shrink-0" />
                  </div>
                  <Skeleton className="h-2 w-full rounded-full" />
                </div>
              ))}
            </div>
          </div>
          <CardFooter>
            <Skeleton className="h-9 w-full rounded-md" />
          </CardFooter>
        </>
      ) : metrics.length > 0 ? (
        <>
          <div className="flex items-center justify-between border-b px-4 py-2">
            <span className="truncate text-xs font-medium text-muted-foreground">{name}</span>
            <div className="inline-flex items-center gap-0.5 rounded-md bg-muted p-0.5">
              {(
                [
                  { id: 'list', icon: List, label: 'List' },
                  { id: 'bar', icon: BarChart3, label: 'Bar' },
                  { id: 'ring', icon: CircleDot, label: 'Ring' },
                ] as const
              ).map((option) => {
                const Icon = option.icon
                const active = viewMode === option.id
                return (
                  <Button
                    key={option.id}
                    type="button"
                    size="icon-xs"
                    variant={active ? 'secondary' : 'ghost'}
                    aria-label={`${name}: ${option.label}`}
                    aria-pressed={active}
                    className={cn('size-6', active && 'bg-background shadow-xs')}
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
            <CardContent className="flex flex-1 flex-col justify-center gap-3 py-4">
              <BarChart
                data={barData}
                xDataKey="label"
                orientation="horizontal"
                aspectRatio="4 / 3"
                margin={{ top: 8, right: 16, bottom: 8, left: 8 }}
                barGap={0.28}
                animationDuration={500}
              >
                <Bar dataKey="count" fill="var(--chart-1)" lineCap={4} />
                <ChartTooltip
                  showDatePill={false}
                  showDots={false}
                  rows={(point) => [
                    {
                      color: 'var(--chart-1)',
                      label:
                        typeof point.label === 'string' || typeof point.label === 'number'
                          ? String(point.label)
                          : '',
                      value: formatNumber(Number(point.count ?? 0), i18n.language),
                    },
                  ]}
                />
              </BarChart>
              <div className="space-y-1">
                {top5.map((item, idx) => (
                  <button
                    key={`${item.name}-${idx}`}
                    type="button"
                    disabled={!canFilter}
                    onClick={() => handleSelectItem(item.name)}
                    className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-muted/60 disabled:cursor-default"
                  >
                    <span className="truncate text-foreground">
                      {formatMetricLabel(item.name, type, i18n.language, t('dashboard.none'))}
                    </span>
                    <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                      {formatNumber(item.count, i18n.language)} ({item.percent ?? 0}%)
                    </span>
                  </button>
                ))}
              </div>
            </CardContent>
          ) : (
            <CardContent className="flex flex-1 flex-col items-center justify-center gap-3 py-4">
              <RingChart
                data={ringData}
                size={168}
                strokeWidth={9}
                ringGap={4}
                baseInnerRadius={42}
                animationDuration={650}
                hoveredIndex={hoveredRingIndex}
                onHoverChange={setHoveredRingIndex}
              >
                {ringData.map((item, index) => (
                  <Ring key={`${item.rawName}-${index}`} index={index} color={item.color} />
                ))}
                <RingCenter defaultLabel={t('dashboard.visits')} />
              </RingChart>

              <div className="w-full space-y-1">
                {ringData.map((item, index) => (
                  <button
                    key={`${item.rawName}-${index}`}
                    type="button"
                    disabled={!canFilter}
                    onMouseEnter={() => setHoveredRingIndex(index)}
                    onMouseLeave={() => setHoveredRingIndex(null)}
                    onClick={() => handleSelectItem(item.rawName)}
                    className={cn(
                      'flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-muted/60 disabled:cursor-default',
                      hoveredRingIndex === index && 'bg-muted/60',
                    )}
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span
                        className="size-2 shrink-0 rounded-full"
                        style={{ backgroundColor: item.color }}
                        aria-hidden="true"
                      />
                      <span className="truncate text-foreground">{item.label}</span>
                    </span>
                    <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
                      {formatNumber(item.value, i18n.language)}
                    </span>
                  </button>
                ))}
              </div>
            </CardContent>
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
