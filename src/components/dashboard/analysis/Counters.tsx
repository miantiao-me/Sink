import NumberFlow from '@number-flow/react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Flame, MousePointerClick, Users } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api'
import { getFormatLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { CounterData } from '@/types'

const DEFAULT_DATA: CounterData = {
  visits: 0,
  visitors: 0,
  referers: 0,
}

export function AnalysisCounters({ linkId }: { linkId?: string }) {
  const { t, i18n } = useTranslation()
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)

  const query = useQuery({
    queryKey: ['stats-counters', linkId ?? null, dateRange.startAt, dateRange.endAt, filters],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ data: CounterData[] }>('/api/stats/counters', {
        signal,
        query: {
          ...filters,
          ...(linkId ? { id: linkId } : {}),
          startAt: dateRange.startAt,
          endAt: dateRange.endAt,
        },
      })
      return result.data?.[0] ?? DEFAULT_DATA
    },
  })

  if (query.isError) {
    return (
      <Alert variant="destructive">
        <AlertTitle>{t('dashboard.realtime.stats_error')}</AlertTitle>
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

  const counters = query.data ?? DEFAULT_DATA
  const showInitialSkeleton = query.isPending && !query.isPlaceholderData

  const cards = [
    {
      key: 'visits',
      label: t('dashboard.visits'),
      value: counters.visits,
      icon: MousePointerClick,
    },
    { key: 'visitors', label: t('dashboard.visitors'), value: counters.visitors, icon: Users },
    { key: 'referers', label: t('dashboard.referers'), value: counters.referers, icon: Flame },
  ]

  return (
    <div aria-busy={query.isFetching} className="grid gap-4 sm:grid-cols-3 sm:gap-3 lg:gap-4">
      {cards.map((card) => {
        const Icon = card.icon
        return (
          <Card key={card.key} size="sm">
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-sm font-medium">
                <h2>{card.label}</h2>
              </CardTitle>
              <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="relative min-h-8">
                <NumberFlow
                  className={cn(
                    'block text-2xl font-bold tabular-nums',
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
