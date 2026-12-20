import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent, CardFooter } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { MetricItem } from '@/types'

import { MetricDetailsDialog } from './MetricDetailsDialog'
import { MetricsList } from './MetricsList'

interface RawMetricData {
  name: string
  count: number
}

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

  const metrics: MetricItem[] = useMemo(() => {
    const raw = query.data ?? []
    const total = raw.reduce((acc, cur) => acc + Number(cur.count), 0)
    return raw.map((item) => ({
      ...item,
      count: Number(item.count),
      percent:
        total > 0
          ? Math.floor((Number(item.count) / total) * 100) || (Number(item.count) ? 1 : 0)
          : 0,
    }))
  }, [query.data])

  const top10 = useMemo(() => metrics.slice(0, 10), [metrics])
  const showInitialSkeleton = query.isPending && !query.isPlaceholderData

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
          <MetricsList metrics={top10} type={type} viewportHeight={316} />
          <CardFooter>
            <MetricDetailsDialog title={name} metrics={metrics} type={type} />
          </CardFooter>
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
