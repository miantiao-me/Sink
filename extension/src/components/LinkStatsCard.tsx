import { useQuery } from '@tanstack/react-query'
import { Flame, MousePointerClick, Users } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'

import { SHORT_WINDOWS as WINDOWS } from '#shared/utils/analytics-range'
import { formatCompactCount } from '#shared/utils/number'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { CompactTabsList } from '~/components/ExtensionControls'
import { getLinkCounters, getLinkViews } from '~/lib/client'
import type { MessageKey, Translator } from '~/lib/i18n'
import {
  fillTrendSeries,
  formatNumberCount,
  getClientTimeZone,
  getStatsRange,
  type StatsWindow,
} from '~/lib/stats'
import type { InstanceProfile } from '~/lib/storage'

const SparklineChart = lazy(() =>
  import('./SparklineChart').then(({ SparklineChart }) => ({ default: SparklineChart })),
)

interface LinkStatsCardProps {
  instance: InstanceProfile
  linkId?: string
  slug?: string
  locale: string
  t: Translator
}

const WINDOW_TITLE_KEYS: Record<StatsWindow, MessageKey> = {
  '24h': 'stats.last_24h',
  '7d': 'stats.last_7d',
  '30d': 'stats.last_30d',
}

const WINDOW_SHORT_KEYS: Record<StatsWindow, MessageKey> = {
  '24h': 'stats.range_24h',
  '7d': 'stats.range_7d',
  '30d': 'stats.range_30d',
}

export function LinkStatsCard({ instance, linkId, slug, locale, t }: LinkStatsCardProps) {
  const [windowKey, setWindowKey] = useState<StatsWindow>('7d')
  const timezone = useMemo(() => getClientTimeZone(), [])

  // Prefer stable query key across slug -> hydrated id transitions to avoid duplicate queries.
  const targetKey = slug ?? linkId ?? '__instance__'
  const targetFilter = linkId ? { id: linkId } : slug ? { slug } : {}

  const countersQuery = useQuery({
    queryKey: ['stats-counters', instance.id, targetKey, windowKey],
    queryFn: ({ signal }) => {
      const range = getStatsRange(windowKey)
      return getLinkCounters(
        instance,
        {
          ...targetFilter,
          startAt: range.startAt,
          endAt: range.endAt,
        },
        signal,
      )
    },
  })

  const viewsQuery = useQuery({
    queryKey: ['stats-views', instance.id, targetKey, windowKey, timezone],
    queryFn: async ({ signal }) => {
      const range = getStatsRange(windowKey)
      const data = await getLinkViews(
        instance,
        {
          ...targetFilter,
          unit: range.unit,
          clientTimezone: timezone,
          startAt: range.startAt,
          endAt: range.endAt,
        },
        signal,
      )
      return { data, range }
    },
  })

  const counters = countersQuery.data?.[0] ?? { visits: 0, visitors: 0, referers: 0 }
  const trendPoints = useMemo(() => {
    if (!viewsQuery.data) return []
    return fillTrendSeries(viewsQuery.data.data, viewsQuery.data.range, locale)
  }, [viewsQuery.data, locale])

  const totalTrendVisits = useMemo(
    () => trendPoints.reduce((sum, p) => sum + p.visits, 0),
    [trendPoints],
  )

  const metrics = [
    {
      key: 'visits',
      label: t('stats.visits'),
      value: counters.visits,
      icon: MousePointerClick,
    },
    {
      key: 'visitors',
      label: t('stats.visitors'),
      value: counters.visitors,
      icon: Users,
    },
    {
      key: 'referers',
      label: t('stats.referers'),
      value: counters.referers,
      icon: Flame,
    },
  ]

  const isError = countersQuery.isError || viewsQuery.isError

  return (
    <div className={cn('flex flex-col gap-3', (slug || linkId) && 'border-t pt-3')}>
      <div className="flex items-center justify-between gap-2">
        <span
          className="truncate text-xs font-medium text-muted-foreground"
          title={t(WINDOW_TITLE_KEYS[windowKey])}
        >
          {t(WINDOW_TITLE_KEYS[windowKey])}
        </span>
        <Tabs
          value={windowKey}
          onValueChange={(next) => {
            if (next === '24h' || next === '7d' || next === '30d') setWindowKey(next)
          }}
        >
          <CompactTabsList size="xs" aria-label={t(WINDOW_TITLE_KEYS[windowKey])}>
            {WINDOWS.map((option) => (
              <TabsTrigger key={option} value={option} className="h-5 px-1.5 text-[11px]">
                {t(WINDOW_SHORT_KEYS[option])}
              </TabsTrigger>
            ))}
          </CompactTabsList>
        </Tabs>
      </div>

      {isError ? (
        <div className="flex min-h-35 items-center justify-center gap-2 text-xs text-muted-foreground">
          <span>{t('stats.unavailable')}</span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => {
              void countersQuery.refetch()
              void viewsQuery.refetch()
            }}
          >
            {t('common.retry')}
          </Button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2">
            {metrics.map((metric) => {
              const Icon = metric.icon
              return (
                <div key={metric.key} className="flex min-w-0 flex-col gap-1">
                  <span className="flex h-4 items-center gap-1 text-xs text-muted-foreground">
                    <Icon className="size-3 shrink-0" aria-hidden="true" />
                    <span className="truncate" title={metric.label}>
                      {metric.label}
                    </span>
                  </span>
                  {countersQuery.isPending ? (
                    <Skeleton className="h-5 w-12" />
                  ) : (
                    <span
                      title={formatNumberCount(metric.value, locale)}
                      className="truncate font-mono text-sm font-semibold text-foreground tabular-nums"
                    >
                      {formatCompactCount(metric.value, locale)}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          {viewsQuery.isPending ? (
            <TrendSkeleton />
          ) : (
            <Suspense fallback={<TrendSkeleton />}>
              <SparklineChart
                points={trendPoints}
                locale={locale}
                key={JSON.stringify([targetKey, windowKey])}
                visitsLabel={t('stats.visits')}
                visitorsLabel={t('stats.visitors')}
                emptyLabel={t('stats.no_data')}
                ariaLabel={t('stats.sparkline_label', {
                  total: totalTrendVisits,
                  points: trendPoints.length,
                })}
              />
            </Suspense>
          )}
        </>
      )}
    </div>
  )
}

function TrendSkeleton() {
  return (
    <div className="flex flex-col gap-1" aria-busy="true">
      <div className="flex h-4 items-center justify-between">
        <Skeleton className="h-3 w-12" />
        <Skeleton className="h-3 w-12" />
      </div>
      <Skeleton className="h-17 w-full" />
    </div>
  )
}

export function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <Skeleton className="h-4 w-20" />
        <Skeleton className="h-6 w-28" />
      </div>
      <div className="grid grid-cols-3 gap-2">
        {[1, 2, 3].map((i) => (
          <div key={i} className="flex flex-col gap-1">
            <Skeleton className="h-4 w-3/4" />
            <Skeleton className="h-5 w-12" />
          </div>
        ))}
      </div>
      <TrendSkeleton />
    </div>
  )
}
