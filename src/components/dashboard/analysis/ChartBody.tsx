import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useId, useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import { Area } from '@/components/charts/area'
import { AreaChart } from '@/components/charts/area-chart'
import { Bar } from '@/components/charts/bar'
import { BarChart } from '@/components/charts/bar-chart'
import { Grid } from '@/components/charts/grid'
import { ChartTooltip } from '@/components/charts/tooltip'
import { XAxis } from '@/components/charts/x-axis'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { apiFetch } from '@/lib/api'
import type { DashboardSlugFilters } from '@/lib/dashboard-query'
import { getFormatLocale } from '@/lib/i18n'
import { formatNumber } from '@/lib/number'
import { getTimeZone } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { ViewDataPoint } from '@/types'

const ONE_HOUR = 60 * 60
const ONE_DAY = 24 * 60 * 60

function getUnit(startAt: number, endAt: number): 'minute' | 'hour' | 'day' {
  if (startAt && endAt && endAt - startAt <= ONE_HOUR) return 'minute'
  if (startAt && endAt && endAt - startAt <= ONE_DAY) return 'hour'
  return 'day'
}

function parseTimeToDate(time: string): Date {
  if (time.includes(' ')) {
    const [datePart, timePart] = time.split(' ')
    const normalizedTime = (timePart ?? '').includes(':')
      ? timePart
      : `${(timePart ?? '').padStart(2, '0')}:00`
    return new Date(`${datePart}T${normalizedTime}:00`)
  }
  return new Date(time)
}

export interface AnalysisChartBodyProps {
  className?: string
  mode?: 'full' | 'simple'
  chartType?: 'area' | 'bar'
  startAt?: number
  endAt?: number
  filters?: DashboardSlugFilters
  linkId?: string
  isPaused?: boolean
}

export function AnalysisChartBody({
  className,
  mode = 'full',
  chartType = 'area',
  startAt: startAtProp,
  endAt: endAtProp,
  filters: filtersProp,
  linkId,
  isPaused = false,
}: AnalysisChartBodyProps) {
  const { t, i18n } = useTranslation()
  const storeDateRange = useAnalysisStore((state) => state.dateRange)
  const storeFilters = useAnalysisStore((state) => state.filters)
  const summaryId = `trend-summary-${useId()}`

  const startAt = startAtProp ?? storeDateRange.startAt
  const endAt = endAtProp ?? storeDateRange.endAt
  const effectiveFilters = filtersProp ?? storeFilters
  const unit = getUnit(startAt, endAt)

  const query = useQuery({
    queryKey: ['stats-views', linkId ?? null, unit, startAt, endAt, effectiveFilters],
    enabled: !isPaused && Boolean(startAt && endAt),
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ data: ViewDataPoint[] }>('/api/stats/views', {
        signal,
        query: {
          ...effectiveFilters,
          ...(linkId ? { id: linkId } : {}),
          unit,
          clientTimezone: getTimeZone(),
          startAt,
          endAt,
        },
      })
      return (result.data ?? []).map((item) => ({
        ...item,
        visits: Number(item.visits),
        visitors: Number(item.visitors),
      }))
    },
  })

  const views = useMemo(() => query.data ?? [], [query.data])
  const chartData = useMemo(() => {
    const labelFormatter = new Intl.DateTimeFormat(
      getFormatLocale(i18n.language),
      unit === 'day' ? { month: 'short', day: 'numeric' } : { hour: '2-digit', minute: '2-digit' },
    )
    return views.map((item) => {
      const date = parseTimeToDate(item.time)
      const label = Number.isFinite(date.getTime()) ? labelFormatter.format(date) : item.time
      return {
        date: Number.isFinite(date.getTime()) ? date : new Date(),
        label,
        time: item.time,
        visits: item.visits,
        visitors: item.visitors,
      }
    })
  }, [views, unit, i18n.language])

  const chartSummary = useMemo(() => {
    if (!views.length) return t('dashboard.no_data')
    const totalVisits = views.reduce((sum, item) => sum + item.visits, 0)
    const totalVisitors = views.reduce((sum, item) => sum + item.visitors, 0)
    const peak = views.reduce<ViewDataPoint | undefined>(
      (best, item) => (!best || item.visits > best.visits ? item : best),
      undefined,
    )
    if (!peak) return t('dashboard.no_data')

    const peakDate = parseTimeToDate(peak.time)
    const peakTime = Number.isFinite(peakDate.getTime())
      ? new Intl.DateTimeFormat(
          getFormatLocale(i18n.language),
          unit === 'day' ? { dateStyle: 'medium' } : { dateStyle: 'short', timeStyle: 'short' },
        ).format(peakDate)
      : peak.time

    const key =
      mode === 'full'
        ? 'dashboard.analysis.chart_summary_with_visitors'
        : 'dashboard.analysis.chart_summary'
    return t(key, {
      totalVisits: formatNumber(totalVisits, i18n.language),
      totalVisitors: formatNumber(totalVisitors, i18n.language),
      peakVisits: formatNumber(peak.visits, i18n.language),
      peakTime,
    })
  }, [views, mode, unit, i18n.language, t])

  const showInitialSkeleton = query.isPending && !query.isPlaceholderData
  const isAreaMode = chartType === 'area' && chartData.length > 1
  const aspectClass = mode === 'simple' ? 'h-full w-full' : 'aspect-4/1 w-full'
  const aspectRatio = mode === 'simple' ? '16 / 9' : '4 / 1'

  const tooltipRows = (point: Record<string, unknown>) => {
    const rows = [
      {
        color: 'var(--chart-1)',
        label: t('dashboard.visits'),
        value: formatNumber(Number(point.visits ?? 0), i18n.language),
      },
    ]
    if (mode === 'full') {
      rows.push({
        color: 'var(--chart-2)',
        label: t('dashboard.visitors'),
        value: formatNumber(Number(point.visitors ?? 0), i18n.language),
      })
    }
    return rows
  }

  return (
    <div dir="ltr" className={className}>
      {showInitialSkeleton ? (
        <output aria-busy="true" className={cn('relative block', aspectClass)}>
          <span className="sr-only">{t('dashboard.loading')}</span>
          <div aria-hidden="true" className="absolute inset-0">
            <div className="absolute inset-y-2 right-2 left-6 overflow-hidden border-b border-l border-border">
              <div className="absolute top-1/3 w-full border-t border-border/60" />
              <div className="absolute top-2/3 w-full border-t border-border/60" />
              <Skeleton className="absolute inset-x-2 bottom-1 h-3/4 rounded-sm opacity-70 [clip-path:polygon(0_82%,18%_62%,36%_72%,54%_24%,72%_48%,88%_10%,100%_34%,100%_100%,0_100%)]" />
            </div>
            <div className="absolute right-2 bottom-0 left-6 flex justify-between">
              {Array.from({ length: 4 }, (_, index) => (
                <Skeleton key={index} className="h-1.5 w-8 rounded-sm" />
              ))}
            </div>
          </div>
        </output>
      ) : query.isError ? (
        <div
          className={cn('flex items-center justify-center text-sm text-destructive', aspectClass)}
          role="alert"
        >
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
      ) : !chartData.length ? (
        <output
          className={cn(
            'flex items-center justify-center text-sm text-muted-foreground',
            aspectClass,
          )}
        >
          {t('dashboard.no_data')}
        </output>
      ) : isAreaMode ? (
        <div
          aria-label={t('dashboard.visits')}
          aria-describedby={summaryId}
          className={cn('transition-opacity duration-300', query.isFetching && 'opacity-70')}
        >
          <AreaChart
            data={chartData}
            xDataKey="date"
            aspectRatio={aspectRatio}
            margin={
              mode === 'simple'
                ? { top: 8, right: 8, bottom: 8, left: 8 }
                : { top: 20, right: 16, bottom: 36, left: 16 }
            }
          >
            <Grid horizontal numTicksRows={3} />
            <Area
              dataKey="visits"
              fill="var(--chart-1)"
              stroke="var(--chart-1)"
              fillOpacity={0.35}
            />
            {mode === 'full' ? (
              <Area
                dataKey="visitors"
                fill="var(--chart-2)"
                stroke="var(--chart-2)"
                fillOpacity={0.25}
              />
            ) : null}
            {mode === 'full' ? <XAxis numTicks={6} /> : null}
            <ChartTooltip rows={tooltipRows} showDatePill={mode === 'full'} />
          </AreaChart>
        </div>
      ) : (
        <div
          aria-label={t('dashboard.visits')}
          aria-describedby={summaryId}
          className={cn(
            'transition-opacity duration-300',
            mode === 'simple' && 'h-full w-full',
            query.isFetching && 'opacity-70',
          )}
        >
          <BarChart
            data={chartData}
            xDataKey="label"
            aspectRatio={aspectRatio}
            margin={
              mode === 'simple'
                ? { top: 6, right: 4, bottom: 6, left: 4 }
                : { top: 20, right: 16, bottom: 32, left: 16 }
            }
            barGap={0.18}
          >
            {mode === 'full' ? <Grid horizontal numTicksRows={3} /> : null}
            <Bar dataKey="visits" fill="var(--chart-1)" lineCap={4} />
            {mode === 'full' ? <Bar dataKey="visitors" fill="var(--chart-2)" lineCap={4} /> : null}
            <ChartTooltip rows={tooltipRows} showDatePill={false} />
          </BarChart>
        </div>
      )}

      {chartData.length > 0 ? (
        <p id={summaryId} className="sr-only">
          {chartSummary}
        </p>
      ) : null}
    </div>
  )
}
