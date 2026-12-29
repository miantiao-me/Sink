import NumberFlow from '@number-flow/react'
import { Flame, MousePointerClick, TrendingDown, TrendingUp, Users } from 'lucide-react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { computePercentDelta, computePreviousRange } from '#shared/utils/analytics-range'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { EMPTY_COUNTERS, useAnalysisCounters } from '@/hooks/use-analysis-queries'
import { getFormatLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'

function TrendDeltaBadge({ delta }: { delta: number | null }) {
  if (delta === null) return null
  const isPositive = delta > 0
  const isNegative = delta < 0
  return (
    <Badge
      variant="secondary"
      dir="ltr"
      className={cn(
        'gap-0.5 px-1.5 py-0 font-mono text-[11px] font-medium tabular-nums',
        isPositive && 'bg-success/12 text-success-foreground',
        isNegative && 'bg-destructive/12 text-destructive-foreground',
      )}
    >
      {isPositive ? (
        <TrendingUp className="size-3" aria-hidden="true" />
      ) : isNegative ? (
        <TrendingDown className="size-3" aria-hidden="true" />
      ) : null}
      {isPositive ? `+${delta}%` : `${delta}%`}
    </Badge>
  )
}

export function AnalysisCounters({ linkId }: { linkId?: string }) {
  const { t, i18n } = useTranslation()
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)

  const prevRange = useMemo(() => computePreviousRange(dateRange), [dateRange])
  const query = useAnalysisCounters(dateRange, filters, linkId)
  const previousQuery = useAnalysisCounters(prevRange, filters, linkId)

  if (query.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{t('dashboard.stats_error')}</AlertTitle>
        <AlertDescription>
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
        </AlertDescription>
      </Alert>
    )
  }

  const counters = query.data ?? EMPTY_COUNTERS
  const previous =
    query.isPlaceholderData || previousQuery.isPlaceholderData ? undefined : previousQuery.data
  const showInitialSkeleton = query.isPending && !query.isPlaceholderData

  const cards = [
    {
      key: 'visits' as const,
      label: t('dashboard.visits'),
      value: counters.visits,
      delta: previous ? computePercentDelta(counters.visits, previous.visits) : null,
      icon: MousePointerClick,
    },
    {
      key: 'visitors' as const,
      label: t('dashboard.visitors'),
      value: counters.visitors,
      delta: previous ? computePercentDelta(counters.visitors, previous.visitors) : null,
      icon: Users,
    },
    {
      key: 'referers' as const,
      label: t('dashboard.referers'),
      value: counters.referers,
      delta: previous ? computePercentDelta(counters.referers, previous.referers) : null,
      icon: Flame,
    },
  ]

  return (
    <div aria-busy={query.isFetching} className="grid gap-4 sm:grid-cols-3 sm:gap-3 lg:gap-4">
      {cards.map((card) => {
        const Icon = card.icon
        return (
          <Card key={card.key} size="sm">
            <CardHeader className="flex flex-row items-center justify-between gap-2">
              <CardTitle className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <h2>{card.label}</h2>
              </CardTitle>
              {!showInitialSkeleton ? <TrendDeltaBadge delta={card.delta} /> : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-2">
              <div className="relative min-h-8">
                <NumberFlow
                  className={cn(
                    'block h-8 text-2xl font-bold tracking-tight tabular-nums rtl:text-right',
                    showInitialSkeleton && 'opacity-0',
                  )}
                  value={card.value}
                  locales={getFormatLocale(i18n.language)}
                />
                {showInitialSkeleton ? (
                  <Skeleton className="absolute inset-y-0 start-0 h-8 w-20" aria-hidden="true" />
                ) : null}
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
