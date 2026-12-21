import { useId, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Area } from '@/components/charts/area'
import { AreaChart } from '@/components/charts/area-chart'
import { Bar } from '@/components/charts/bar'
import { BarChart } from '@/components/charts/bar-chart'
import { Grid } from '@/components/charts/grid'
import {
  Legend,
  LegendItem,
  type LegendItemData,
  LegendLabel,
  LegendMarker,
  LegendValue,
} from '@/components/charts/legend'
import { SegmentBackground, SegmentLineFrom, SegmentLineTo } from '@/components/charts/segment'
import { ChartTooltip } from '@/components/charts/tooltip'
import { XAxis } from '@/components/charts/x-axis'
import { YAxis } from '@/components/charts/y-axis'
import { Button } from '@/components/ui/button'
import { useAnalysisViews } from '@/hooks/use-analysis-queries'
import { useMediaQuery } from '@/hooks/use-media-query'
import type { DashboardSlugFilters } from '@/lib/dashboard-query'
import { formatNumber } from '@/lib/number'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { ViewDataPoint } from '@/types'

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
  const [hoveredLegendIndex, setHoveredLegendIndex] = useState<number | null>(null)

  const startAt = startAtProp ?? storeDateRange.startAt
  const endAt = endAtProp ?? storeDateRange.endAt
  const effectiveFilters = filtersProp ?? storeFilters
  const { query, unit } = useAnalysisViews({ startAt, endAt }, effectiveFilters, linkId, isPaused)

  const views = useMemo(() => query.data ?? [], [query.data])
  const chartData = useMemo(() => {
    const labelFormatter = new Intl.DateTimeFormat(
      i18n.language,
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

  const totals = useMemo(() => {
    let totalVisits = 0
    let totalVisitors = 0
    for (const item of views) {
      totalVisits += item.visits
      totalVisitors += item.visitors
    }
    return { totalVisits, totalVisitors }
  }, [views])

  const legendItems: LegendItemData[] = useMemo(
    () => [
      { label: t('dashboard.visits'), value: totals.totalVisits, color: 'var(--chart-1)' },
      { label: t('dashboard.visitors'), value: totals.totalVisitors, color: 'var(--chart-2)' },
    ],
    [t, totals.totalVisits, totals.totalVisitors],
  )

  const chartSummary = useMemo(() => {
    if (!views.length) return t('dashboard.no_data')
    const peak = views.reduce<ViewDataPoint | undefined>(
      (best, item) => (!best || item.visits > best.visits ? item : best),
      undefined,
    )
    if (!peak) return t('dashboard.no_data')

    const peakDate = parseTimeToDate(peak.time)
    const peakTime = Number.isFinite(peakDate.getTime())
      ? new Intl.DateTimeFormat(
          i18n.language,
          unit === 'day' ? { dateStyle: 'medium' } : { dateStyle: 'short', timeStyle: 'short' },
        ).format(peakDate)
      : peak.time

    const key =
      mode === 'full'
        ? 'dashboard.analysis.chart_summary_with_visitors'
        : 'dashboard.analysis.chart_summary'
    return t(key, {
      totalVisits: formatNumber(totals.totalVisits, i18n.language),
      totalVisitors: formatNumber(totals.totalVisitors, i18n.language),
      peakVisits: formatNumber(peak.visits, i18n.language),
      peakTime,
    })
  }, [views, totals, mode, unit, i18n.language, t])

  const showInitialSkeleton = query.isPending && !query.isPlaceholderData
  const isDesktop = useMediaQuery('(min-width: 1024px)', true)
  const isTablet = useMediaQuery('(min-width: 640px)', true)
  const isAreaMode = chartType === 'area' && (showInitialSkeleton || chartData.length > 1)
  const aspectClass =
    mode === 'simple' ? 'h-full w-full' : 'aspect-16/10 w-full sm:aspect-2/1 lg:aspect-4/1'
  const aspectRatio =
    mode === 'simple' ? '16 / 9' : isDesktop ? '4 / 1' : isTablet ? '2 / 1' : '16 / 10'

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
    <div className={className}>
      {query.isError ? (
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
      ) : !showInitialSkeleton && !chartData.length ? (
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
          className={cn(
            'space-y-3 transition-opacity duration-300',
            query.isFetching && !showInitialSkeleton && 'opacity-70',
          )}
        >
          {mode === 'full' && !showInitialSkeleton ? (
            <div className="flex justify-end">
              <Legend
                items={legendItems}
                hoveredIndex={hoveredLegendIndex}
                onHoverChange={setHoveredLegendIndex}
                className="flex flex-row flex-wrap items-center gap-3"
              >
                <LegendItem className="flex items-center gap-1.5 rounded-md px-1.5 py-0.5 text-xs">
                  <LegendMarker className="size-2 rounded-full" />
                  <LegendLabel className="text-muted-foreground" />
                  <LegendValue
                    className="font-mono font-medium text-foreground tabular-nums"
                    formatValue={(val) => formatNumber(val, i18n.language)}
                  />
                </LegendItem>
              </Legend>
            </div>
          ) : null}

          <AreaChart
            data={chartData}
            xDataKey="date"
            status={showInitialSkeleton ? 'loading' : 'ready'}
            loadingLabel={mode === 'full' ? t('dashboard.loading') : ''}
            aspectRatio={aspectRatio}
            animationDuration={650}
            margin={
              mode === 'simple'
                ? { top: 8, right: 8, bottom: 8, left: 8 }
                : { top: 16, right: 16, bottom: 32, left: 40 }
            }
          >
            <Grid horizontal numTicksRows={3} />
            <SegmentBackground />
            <SegmentLineFrom />
            <SegmentLineTo />
            <Area
              dataKey="visits"
              fill="var(--chart-1)"
              stroke="var(--chart-1)"
              fillOpacity={hoveredLegendIndex === 1 ? 0.08 : 0.32}
              strokeWidth={hoveredLegendIndex === 1 ? 1.25 : 2}
              loadingStyle="sweep"
            />
            {mode === 'full' ? (
              <Area
                dataKey="visitors"
                fill="var(--chart-2)"
                stroke="var(--chart-2)"
                fillOpacity={hoveredLegendIndex === 0 ? 0.06 : 0.22}
                strokeWidth={hoveredLegendIndex === 0 ? 1.25 : 1.75}
                loadingStyle="sweep"
              />
            ) : null}
            {mode === 'full' ? <YAxis numTicks={4} /> : null}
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
            query.isFetching && !showInitialSkeleton && 'opacity-70',
          )}
        >
          <BarChart
            data={chartData}
            xDataKey="label"
            status={showInitialSkeleton ? 'loading' : 'ready'}
            aspectRatio={aspectRatio}
            animationDuration={550}
            margin={
              mode === 'simple'
                ? { top: 6, right: 4, bottom: 6, left: 4 }
                : { top: 16, right: 16, bottom: 28, left: 16 }
            }
            barGap={0.18}
          >
            {mode === 'full' ? <Grid horizontal numTicksRows={3} /> : null}
            <Bar dataKey="visits" fill="var(--chart-1)" lineCap={4} />
            {mode === 'full' ? <Bar dataKey="visitors" fill="var(--chart-2)" lineCap={4} /> : null}
            <ChartTooltip rows={tooltipRows} showDatePill={false} showDots={false} />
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
