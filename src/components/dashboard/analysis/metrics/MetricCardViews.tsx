import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Bar } from '@/components/charts/bar'
import { BarChart } from '@/components/charts/bar-chart'
import { BarLollipop } from '@/components/charts/bar-lollipop'
import { PieCenter } from '@/components/charts/pie-center'
import { PieChart } from '@/components/charts/pie-chart'
import { PieSlice } from '@/components/charts/pie-slice'
import { Ring } from '@/components/charts/ring'
import { RingCenter } from '@/components/charts/ring-center'
import { RingChart } from '@/components/charts/ring-chart'
import { ChartTooltip } from '@/components/charts/tooltip'
import { ChartEffect } from '@/components/dashboard/ChartEffect'
import { CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatMetricLabel } from '@/lib/geo-chart'
import { formatNumber, formatPercent } from '@/lib/number'
import { cn } from '@/lib/utils'
import type { MetricItem } from '@/types'

const CHART_PALETTE_VARS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
] as const

export type MetricViewMode = 'list' | 'bar' | 'ring' | 'donut' | 'lollipop' | 'treemap'

export function MetricCardSkeleton({ viewMode }: { viewMode: Exclude<MetricViewMode, 'list'> }) {
  if (viewMode === 'treemap')
    return (
      <CardContent className="flex-1">
        <Skeleton className="flex-1" />
      </CardContent>
    )
  return (
    <CardContent className="flex flex-1 flex-col justify-center gap-3">
      <Skeleton
        className={
          viewMode === 'ring' || viewMode === 'donut'
            ? 'mx-auto size-42 rounded-full'
            : 'h-40 w-full'
        }
      />
      <div className="space-y-1">
        {Array.from({ length: 5 }, (_, index) => (
          <div key={index} className="flex h-6 items-center gap-2 px-1.5">
            <Skeleton className="size-2 rounded-full" />
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="ms-auto h-3 w-20" />
          </div>
        ))}
      </div>
    </CardContent>
  )
}

export function MetricChartView({
  items,
  totalCount,
  type,
  viewMode,
  canFilter,
  onSelect,
}: {
  items: MetricItem[]
  totalCount: number
  type: string
  viewMode: Exclude<MetricViewMode, 'list' | 'treemap'>
  canFilter: boolean
  onSelect: (rawName: string) => void
}) {
  const { t, i18n } = useTranslation()
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)
  const groupTail = viewMode === 'donut' && items.length > CHART_PALETTE_VARS.length
  const limit = CHART_PALETTE_VARS.length - Number(groupTail)
  const data = items.slice(0, limit).map((item, index) => ({
    label: formatMetricLabel(item.name, type, i18n.language, t('dashboard.none')),
    rawName: item.name,
    value: item.count,
    percent: item.percent ?? 0,
    maxValue: Math.max(totalCount, 1),
    color: CHART_PALETTE_VARS[index],
  }))

  if (groupTail) {
    const value = items.slice(limit).reduce((sum, item) => sum + item.count, 0)
    data.push({
      label: t('dashboard.other_categories'),
      rawName: '',
      value,
      percent: (value / Math.max(totalCount, 1)) * 100,
      maxValue: totalCount,
      color: CHART_PALETTE_VARS[limit],
    })
  }

  return (
    <CardContent className="flex-1 items-center justify-center">
      {viewMode === 'donut' ? (
        <PieChart
          data={data}
          size={168}
          innerRadius={48}
          padAngle={0.025}
          cornerRadius={3}
          hoveredIndex={hoveredIndex}
          onHoverChange={setHoveredIndex}
          enterTransition={{ duration: 0.45 }}
          enterStaggerScale={0.4}
        >
          {data.map((item, index) => (
            <PieSlice key={index} index={index} />
          ))}
          <PieCenter defaultLabel={t('dashboard.visits')} />
          <ChartEffect />
        </PieChart>
      ) : viewMode === 'bar' || viewMode === 'lollipop' ? (
        <BarChart
          data={data}
          xDataKey="rawName"
          orientation={viewMode === 'lollipop' ? 'vertical' : 'horizontal'}
          aspectRatio="auto"
          className="h-40 w-full"
          margin={{ top: 8, right: 16, bottom: 8, left: 8 }}
          barGap={0.28}
          animationDuration={500}
        >
          {viewMode === 'lollipop' ? (
            <BarLollipop dataKey="value" colorKey="color" stemDasharray="" stemWidth={2} />
          ) : (
            <Bar dataKey="value" colorKey="color" lineCap={4} />
          )}
          <ChartTooltip
            showDatePill={false}
            showDots={false}
            rows={(point) => [
              {
                color: String(point.color),
                label: String(point.label),
                value: formatNumber(Number(point.value ?? 0), i18n.language),
              },
            ]}
          />
          <ChartEffect />
        </BarChart>
      ) : (
        <RingChart
          data={data}
          size={168}
          strokeWidth={9}
          ringGap={4}
          baseInnerRadius={42}
          animationDuration={600}
          hoveredIndex={hoveredIndex}
          onHoverChange={setHoveredIndex}
        >
          {data.map((item, index) => (
            <Ring key={`${item.rawName}-${index}`} index={index} color={item.color} />
          ))}
          <ChartEffect />
          <RingCenter
            defaultLabel={
              items.length > data.length
                ? t('dashboard.top_count', { count: data.length })
                : t('dashboard.visits')
            }
          />
        </RingChart>
      )}

      <div className="w-full space-y-1">
        {data.map((item, index) => (
          <button
            key={`${item.rawName}-${index}`}
            type="button"
            disabled={!canFilter || (groupTail && index === limit)}
            onMouseEnter={() => setHoveredIndex(index)}
            onFocus={() => setHoveredIndex(index)}
            onBlur={() => setHoveredIndex(null)}
            onMouseLeave={() => setHoveredIndex(null)}
            onClick={() => onSelect(item.rawName)}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-start text-xs transition-colors hover:bg-muted/60 disabled:cursor-default',
              hoveredIndex === index && 'bg-muted/60',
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
              {formatNumber(item.value, i18n.language)} (
              {formatPercent(item.percent, i18n.language)})
            </span>
          </button>
        ))}
      </div>
    </CardContent>
  )
}
