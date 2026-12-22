import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { KeyboardEvent } from 'react'
import { useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { apiFetch } from '@/lib/api'
import { formatNumber } from '@/lib/number'
import { getTimeZone, getWeekdayNames } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { HeatmapDataPoint } from '@/types'

const WEEKDAY_INDICES = [1, 2, 3, 4, 5, 6, 7] as const
const HOURS = Array.from({ length: 24 }, (_, i) => i)

export interface AnalysisHeatmapProps {
  metric?: 'visits' | 'visitors'
  linkId?: string
}

export function AnalysisHeatmap({ metric = 'visits', linkId }: AnalysisHeatmapProps) {
  const { t, i18n } = useTranslation()
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)

  const [activeCellIndex, setActiveCellIndex] = useState(0)
  const [openTooltipIndex, setOpenTooltipIndex] = useState<number | null>(null)
  const cellButtonsRef = useRef<Array<HTMLButtonElement | null>>([])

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

  const { grid, maxValue } = useMemo(() => {
    const nextGrid: Record<string, number> = {}
    let max = 0
    for (const item of heatmapData) {
      const value = Number(item[metric])
      nextGrid[`${item.weekday}-${item.hour}`] = value
      if (value > max) max = value
    }
    return { grid: nextGrid, maxValue: max }
  }, [heatmapData, metric])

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

  const getCellValue = (weekday: number, hour: number) => grid[`${weekday}-${hour}`] ?? 0

  const getCellColor = (weekday: number, hour: number) => {
    const value = getCellValue(weekday, hour)
    if (value === 0 || maxValue === 0)
      return 'color-mix(in oklch, var(--foreground) 5%, transparent)'

    const ratio = value / maxValue
    const baseColor = metric === 'visits' ? 'var(--chart-1)' : 'var(--chart-2)'
    const alpha = Math.max(15, Math.round(ratio * 100))
    return `color-mix(in oklch, ${baseColor} ${alpha}%, transparent)`
  }

  const handleCellKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const row = Math.floor(index / HOURS.length)
    const column = index % HOURS.length
    let nextIndex: number

    switch (event.key) {
      case 'ArrowLeft':
        nextIndex = row * HOURS.length + Math.max(0, column - 1)
        break
      case 'ArrowRight':
        nextIndex = row * HOURS.length + Math.min(HOURS.length - 1, column + 1)
        break
      case 'ArrowUp':
        nextIndex = Math.max(0, row - 1) * HOURS.length + column
        break
      case 'ArrowDown':
        nextIndex = Math.min(WEEKDAY_INDICES.length - 1, row + 1) * HOURS.length + column
        break
      default:
        return
    }

    event.preventDefault()
    setActiveCellIndex(nextIndex)
    cellButtonsRef.current[nextIndex]?.focus()
  }

  const showInitialSkeleton = query.isPending && !query.isPlaceholderData

  return (
    <Card>
      <CardContent>
        {showInitialSkeleton ? (
          <output
            aria-busy="true"
            dir="ltr"
            className="block aspect-4/1 w-full overflow-x-auto rounded-sm"
          >
            <span className="sr-only">{t('dashboard.loading')}</span>
            <div aria-hidden="true" className="flex h-full min-w-[600px] flex-col">
              <div className="mb-2 ml-12 grid flex-none grid-cols-12 gap-2">
                {Array.from({ length: 12 }, (_, idx) => (
                  <Skeleton key={idx} className="h-1.5 w-full rounded-sm" />
                ))}
              </div>
              <div className="flex flex-1 flex-col gap-3">
                {WEEKDAY_INDICES.map((weekday) => (
                  <div key={weekday} className="flex flex-1 items-center gap-3">
                    <Skeleton className="h-2 w-9 shrink-0 rounded-sm" />
                    <Skeleton className="h-full flex-1 rounded-sm" />
                  </div>
                ))}
              </div>
            </div>
          </output>
        ) : query.isError ? (
          <div
            role="alert"
            className="flex aspect-4/1 items-center justify-center gap-2 text-sm text-destructive"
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
        ) : !heatmapData.length ? (
          <output className="flex aspect-4/1 items-center justify-center text-sm text-muted-foreground">
            {t('dashboard.no_data')}
          </output>
        ) : (
          <div
            dir="ltr"
            className={cn(
              'aspect-4/1 w-full overflow-x-auto rounded-sm transition-opacity duration-500 ease-out motion-reduce:transition-none',
              query.isFetching ? 'opacity-60' : 'opacity-100',
            )}
          >
            <table
              className="h-full w-full min-w-[600px] table-fixed border-separate border-spacing-1.5"
              aria-busy={query.isFetching}
              aria-label={chartSummary}
            >
              <thead>
                <tr className="h-5">
                  <th scope="col" className="w-10" aria-label={t('dashboard.weekly_trend')} />
                  {HOURS.map((hour) => (
                    <th
                      key={hour}
                      scope="col"
                      className="pb-1 text-center text-[10px] font-normal text-muted-foreground tabular-nums"
                    >
                      {hour}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {WEEKDAY_INDICES.map((weekdayIdx, arrayIdx) => (
                  <tr key={weekdayIdx}>
                    <th
                      scope="row"
                      className="w-10 pr-2 text-right text-[10px] font-normal text-muted-foreground"
                    >
                      {weekdays[arrayIdx]}
                    </th>
                    {HOURS.map((hour) => {
                      const cellIndex = arrayIdx * HOURS.length + hour
                      const value = getCellValue(weekdayIdx, hour)
                      return (
                        <td key={hour} className="relative p-0">
                          <Tooltip
                            open={openTooltipIndex === cellIndex}
                            onOpenChange={(open) => setOpenTooltipIndex(open ? cellIndex : null)}
                          >
                            <TooltipTrigger
                              render={
                                <button
                                  ref={(el) => {
                                    cellButtonsRef.current[cellIndex] = el
                                  }}
                                  type="button"
                                  className="absolute inset-0 block size-full rounded-sm border-0 p-0 transition-[background-color,box-shadow] duration-300 hover:ring-1 hover:ring-foreground/20 focus-visible:z-10 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none"
                                  style={{ backgroundColor: getCellColor(weekdayIdx, hour) }}
                                  tabIndex={activeCellIndex === cellIndex ? 0 : -1}
                                  aria-label={`${weekdays[arrayIdx]} ${hour}:00. ${metricLabel}: ${formatNumber(value, i18n.language)}.`}
                                  onClick={() => {
                                    setActiveCellIndex(cellIndex)
                                    setOpenTooltipIndex(cellIndex)
                                  }}
                                  onFocus={() => setActiveCellIndex(cellIndex)}
                                  onKeyDown={(event) => handleCellKeyDown(event, cellIndex)}
                                />
                              }
                            />
                            <TooltipContent>
                              <p className="font-medium tabular-nums">
                                {weekdays[arrayIdx]} {hour}:00
                              </p>
                              <p className="text-muted-foreground tabular-nums">
                                {metricLabel}: {formatNumber(value, i18n.language)}
                              </p>
                            </TooltipContent>
                          </Tooltip>
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  )
}
