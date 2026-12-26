import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

import {
  HeatmapCells,
  HeatmapChart,
  type HeatmapColumn,
  HeatmapInteractionProvider,
  HeatmapLegend,
  type HeatmapLevelColors,
  HeatmapTooltip,
  HeatmapYAxis,
} from '@/components/charts/heatmap'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { useMediaQuery } from '@/hooks/use-media-query'
import { apiFetch } from '@/lib/api'
import { CHART_SCALE_COLORS } from '@/lib/geo-chart'
import { formatNumber } from '@/lib/number'
import { getTimeZone, getWeekdayNames } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { HeatmapDataPoint } from '@/types'

const WEEKDAY_INDICES = [1, 2, 3, 4, 5, 6, 7] as const
const HOURS = Array.from({ length: 24 }, (_, i) => i)
const HOUR_LABELS = [0, 6, 12, 18, 23] as const

// Reference Monday (2024-01-01) so synthetic cell dates map cleanly to Mon..Sun + 00:00..23:00.
function buildSyntheticSlotDate(weekdayIdx: number, hour: number): Date {
  return new Date(2024, 0, weekdayIdx, hour, 0, 0)
}

const VISITS_LEVEL_COLORS: HeatmapLevelColors = [...CHART_SCALE_COLORS]

const VISITORS_LEVEL_COLORS: HeatmapLevelColors = [
  'var(--chart-scale-01)',
  'color-mix(in oklab, var(--chart-2) 35%, var(--chart-scale-mix))',
  'color-mix(in oklab, var(--chart-2) 55%, var(--chart-scale-mix))',
  'color-mix(in oklab, var(--chart-2) 78%, var(--chart-scale-mix))',
  'var(--chart-2)',
]

export interface AnalysisHeatmapProps {
  metric?: 'visits' | 'visitors'
  linkId?: string
}

export function AnalysisHeatmap({ metric = 'visits', linkId }: AnalysisHeatmapProps) {
  const { t, i18n } = useTranslation()
  const compact = useMediaQuery('(max-width: 639px)')
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)

  const query = useQuery({
    queryKey: ['stats-heatmap', linkId ?? null, dateRange.startAt, dateRange.endAt, filters],
    placeholderData: keepPreviousData,
    queryFn: async ({ signal }) => {
      const result = await apiFetch<{ data: HeatmapDataPoint[] }>('/api/stats/heatmap', {
        signal,
        query: {
          ...filters,
          ...(linkId ? { id: linkId } : {}),
          clientTimezone: getTimeZone(),
          startAt: dateRange.startAt,
          endAt: dateRange.endAt,
        },
      })
      return (result.data ?? []).map((item) => ({
        ...item,
        visitors: Number(item.visitors),
        visits: Number(item.visits),
        weekday: Number(item.weekday),
        hour: Number(item.hour),
      }))
    },
  })

  const heatmapData = useMemo(() => query.data ?? [], [query.data])
  const weekdays = useMemo(() => getWeekdayNames('short', i18n.language), [i18n.language])

  const { columns, grid } = useMemo(() => {
    const grid = new Map<string, number>()
    let max = 0
    for (const item of heatmapData) {
      const val = Number(item[metric])
      grid.set(`${item.weekday}-${item.hour}`, val)
      if (val > max) max = val
    }

    // 24 columns (hours 0..23) × 7 rows (Sun=0..Sat=6 rotated by weekStartDay=1 to Mon..Sun)
    const builtColumns: HeatmapColumn[] = HOURS.map((hour) => ({
      bin: hour,
      bins: [7, 1, 2, 3, 4, 5, 6].map((weekdayIdx, sunBasedIdx) => ({
        bin: sunBasedIdx,
        // Bklit maps counts >= 4 to its darkest fill. Keep raw counts for the tooltip.
        count: max ? Math.ceil(((grid.get(`${weekdayIdx}-${hour}`) ?? 0) / max) * 4) : 0,
        date: buildSyntheticSlotDate(weekdayIdx, hour),
      })),
    }))
    return { columns: builtColumns, grid }
  }, [heatmapData, metric])

  const levelColors = metric === 'visits' ? VISITS_LEVEL_COLORS : VISITORS_LEVEL_COLORS
  const metricLabel = t(metric === 'visits' ? 'dashboard.visits' : 'dashboard.visitors')

  const chartSummary = useMemo(() => {
    const total = heatmapData.reduce((sum, item) => sum + Number(item[metric]), 0)
    const peak = heatmapData.reduce<HeatmapDataPoint | undefined>(
      (current, item) =>
        !current || Number(item[metric]) > Number(current[metric]) ? item : current,
      undefined,
    )
    const base = `${t('dashboard.weekly_trend')}. ${metricLabel}: ${formatNumber(total, i18n.language)}.`
    if (!peak) return base
    const weekdayIndex = WEEKDAY_INDICES.indexOf(
      Number(peak.weekday) as (typeof WEEKDAY_INDICES)[number],
    )
    const weekday = weekdays[weekdayIndex] ?? ''
    return `${base} ${weekday} ${Number(peak.hour)}:00: ${formatNumber(Number(peak[metric]), i18n.language)}.`
  }, [heatmapData, metric, metricLabel, weekdays, i18n.language, t])

  const showInitialSkeleton = query.isPending && !query.isPlaceholderData

  return (
    <Card>
      <CardContent>
        {query.isError ? (
          <div
            role="alert"
            className="flex aspect-16/10 items-center justify-center gap-2 text-sm text-destructive sm:aspect-2/1 lg:aspect-4/1"
          >
            {t('dashboard.stats_error')}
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
        ) : !showInitialSkeleton && !heatmapData.length ? (
          <output className="flex aspect-16/10 items-center justify-center text-sm text-muted-foreground sm:aspect-2/1 lg:aspect-4/1">
            {t('dashboard.no_data')}
          </output>
        ) : (
          <div
            aria-label={chartSummary}
            aria-busy={query.isFetching}
            className={cn(
              'space-y-3 transition-opacity duration-300',
              query.isFetching && !showInitialSkeleton && 'opacity-65',
            )}
          >
            <HeatmapInteractionProvider>
              <div dir="ltr" className="min-w-0">
                <HeatmapChart
                  data={columns}
                  layout="fluid"
                  weekStartDay={1}
                  status={showInitialSkeleton ? 'loading' : 'ready'}
                  levelColors={levelColors}
                  animationDuration={500}
                  gap={compact ? 2 : 4}
                  margin={{ top: 8, right: 8, bottom: 4, left: 42 }}
                  className="w-full"
                >
                  <HeatmapYAxis tickFilter={compact ? 'odd' : 'all'} />
                  <HeatmapCells cornerRadius={compact ? 2 : 4} />
                  <HeatmapTooltip
                    formatLabel={(_, date) => {
                      const count = grid.get(`${date.getDate()}-${date.getHours()}`) ?? 0
                      const hh = String(date.getHours()).padStart(2, '0')
                      return `${hh}:00 · ${formatNumber(count, i18n.language)} ${metricLabel}`
                    }}
                  />
                </HeatmapChart>

                <div className="mt-1.5 grid grid-cols-24 items-center pr-2 pl-[42px] font-mono text-[11px] text-chart-label tabular-nums">
                  {HOUR_LABELS.map((hour) => (
                    <span
                      key={hour}
                      className="justify-self-center"
                      style={{ gridColumn: hour + 1 }}
                    >
                      {String(hour).padStart(2, '0')}
                      {compact ? '' : ':00'}
                    </span>
                  ))}
                </div>
              </div>

              <div className="flex justify-end">
                <HeatmapLegend colorScale={(level) => levelColors[level ?? 0]!} cornerRadius={3} />
              </div>
            </HeatmapInteractionProvider>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
