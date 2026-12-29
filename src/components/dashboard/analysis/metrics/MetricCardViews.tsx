import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { MetricField } from '#shared/schemas/analytics'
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
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import type { MetricItem } from '@/types'

import { MetricFilterActions } from './MetricFilterActions'

const CHART_PALETTE_VARS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
] as const

export type MetricViewMode = 'list' | 'bar' | 'ring' | 'donut' | 'lollipop' | 'treemap'

export function MetricCardSkeleton({ viewMode }: { viewMode: Exclude<MetricViewMode, 'list'> }) {
  return (
    <CardContent className="flex flex-1 flex-col justify-center gap-3">
      <Skeleton
        className={
          viewMode === 'ring' || viewMode === 'donut'
            ? 'mx-auto size-42 rounded-full'
            : viewMode === 'treemap'
              ? 'flex-1'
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
}: {
  items: MetricItem[]
  totalCount: number
  type: MetricField
  viewMode: Exclude<MetricViewMode, 'list' | 'treemap'>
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
          <MetricLegendRow
            key={index}
            type={type}
            name={item.rawName}
            label={item.label}
            value={item.value}
            percent={item.percent}
            color={item.color}
            highlighted={hoveredIndex === index}
            aggregate={groupTail && index === limit}
            onHighlight={(active) => setHoveredIndex(active ? index : null)}
          />
        ))}
      </div>
    </CardContent>
  )
}

interface LegendRowProps {
  type: MetricField
  name: string
  label: string
  color?: string
  value: number
  percent?: number
  highlighted: boolean
  aggregate?: boolean
  onHighlight: (active: boolean) => void
}

export function MetricLegendRow({
  type,
  name,
  label,
  color,
  value,
  percent,
  highlighted,
  aggregate,
  onHighlight,
}: LegendRowProps) {
  const { i18n } = useTranslation()
  const selectMetric = useAnalysisStore((state) => state.selectMetric)
  const enabled = !aggregate && (Boolean(name) || (type !== 'slug' && type !== 'domain'))
  return (
    <div
      onMouseEnter={() => onHighlight(true)}
      onMouseLeave={() => onHighlight(false)}
      onFocus={() => onHighlight(true)}
      onBlur={() => onHighlight(false)}
      className={cn(
        'group/metric relative flex min-h-6 items-center gap-1 rounded-md px-1.5 text-xs hover:bg-muted/60 motion-safe:transition-colors',
        highlighted && 'bg-muted/60',
      )}
    >
      <button
        type="button"
        className="flex min-w-0 items-center gap-2 text-start after:absolute after:inset-0 disabled:cursor-default"
        disabled={!enabled}
        onClick={() => selectMetric(type, name)}
        title={label}
      >
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: color }}
          aria-hidden="true"
        />
        <span className="truncate">{label}</span>
      </button>
      {enabled ? (
        <MetricFilterActions
          label={label}
          onSelect={(exclude) => selectMetric(type, name, exclude)}
          highlighted={highlighted}
        />
      ) : null}
      <span className="ms-auto shrink-0 font-mono text-muted-foreground tabular-nums">
        {formatNumber(value, i18n.language)}
        {percent != null ? ' (' + formatPercent(percent, i18n.language) + ')' : null}
      </span>
    </div>
  )
}
