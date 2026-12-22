import { useQuery } from '@tanstack/react-query'
import { Flame, MousePointerClick, Users } from 'lucide-react'
import { useMemo, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'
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

import { SparklineChart } from './SparklineChart'

interface LinkStatsCardProps {
  instance: InstanceProfile
  linkId?: string
  slug?: string
  locale: string
  t: Translator
  compact?: boolean
  className?: string
}

const WINDOWS: readonly StatsWindow[] = ['24h', '7d', '30d']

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

export function LinkStatsCard({
  instance,
  linkId,
  slug,
  locale,
  t,
  compact = false,
  className,
}: LinkStatsCardProps) {
  const [windowKey, setWindowKey] = useState<StatsWindow>('7d')
  const range = useMemo(() => getStatsRange(windowKey), [windowKey])
  const timezone = useMemo(() => getClientTimeZone(), [])

  const targetFilter = linkId ? { id: linkId } : slug ? { slug } : {}

  const countersQuery = useQuery({
    queryKey: ['stats-counters', instance.id, linkId ?? null, slug ?? null, windowKey],
    queryFn: ({ signal }) =>
      getLinkCounters(
        instance,
        {
          ...targetFilter,
          startAt: range.startAt,
          endAt: range.endAt,
        },
        signal,
      ),
  })

  const viewsQuery = useQuery({
    queryKey: ['stats-views', instance.id, linkId ?? null, slug ?? null, windowKey, timezone],
    queryFn: ({ signal }) =>
      getLinkViews(
        instance,
        {
          ...targetFilter,
          unit: range.unit,
          clientTimezone: timezone,
          startAt: range.startAt,
          endAt: range.endAt,
        },
        signal,
      ),
  })

  const counters = countersQuery.data?.[0] ?? { visits: 0, visitors: 0, referers: 0 }
  const trendPoints = useMemo(
    () => fillTrendSeries(viewsQuery.data ?? [], range, locale),
    [viewsQuery.data, range, locale],
  )
  const totalTrendVisits = useMemo(
    () => trendPoints.reduce((sum, p) => sum + p.visits, 0),
    [trendPoints],
  )

  const metrics = [
    { key: 'visits', label: t('stats.visits'), value: counters.visits, icon: MousePointerClick },
    { key: 'visitors', label: t('stats.visitors'), value: counters.visitors, icon: Users },
    { key: 'referers', label: t('stats.referers'), value: counters.referers, icon: Flame },
  ]

  const isError = countersQuery.isError && viewsQuery.isError

  return (
    <div
      className={cn(
        'flex flex-col gap-2.5 rounded-lg border border-border bg-muted/30 p-3',
        className,
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted-foreground">
          {t(WINDOW_TITLE_KEYS[windowKey])}
        </span>
        <fieldset
          className="inline-flex items-center gap-0.5 rounded-md border-0 bg-muted p-0.5"
          aria-label="Analytics range"
        >
          {WINDOWS.map((option) => (
            <Button
              key={option}
              type="button"
              size="xs"
              variant={windowKey === option ? 'secondary' : 'ghost'}
              aria-pressed={windowKey === option}
              className={cn(
                'h-5 px-1.5 text-[11px]',
                windowKey === option && 'bg-background shadow-xs',
              )}
              onClick={() => setWindowKey(option)}
            >
              {t(WINDOW_SHORT_KEYS[option])}
            </Button>
          ))}
        </fieldset>
      </div>

      {isError ? (
        <div className="flex items-center justify-between text-xs text-muted-foreground">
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
                <div key={metric.key} className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                    <Icon className="size-3" aria-hidden="true" />
                    {metric.label}
                  </span>
                  {countersQuery.isPending ? (
                    <Skeleton className="h-5 w-12" />
                  ) : (
                    <span className="font-mono text-sm font-semibold text-foreground tabular-nums">
                      {formatNumberCount(metric.value, locale)}
                    </span>
                  )}
                </div>
              )
            })}
          </div>

          {viewsQuery.isPending ? (
            <Skeleton className={cn('w-full', compact ? 'h-[58px]' : 'h-[72px]')} />
          ) : (
            <SparklineChart
              points={trendPoints}
              locale={locale}
              height={compact ? 54 : 68}
              visitsLabel={t('stats.visits')}
              emptyLabel={t('stats.no_data')}
              ariaLabel={t('stats.sparkline_label', {
                total: totalTrendVisits,
                points: trendPoints.length,
              })}
            />
          )}
        </>
      )}
    </div>
  )
}
