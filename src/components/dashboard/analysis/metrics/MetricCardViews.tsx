import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Bar } from '@/components/charts/bar'
import { BarChart } from '@/components/charts/bar-chart'
import { Ring } from '@/components/charts/ring'
import { RingCenter } from '@/components/charts/ring-center'
import { RingChart } from '@/components/charts/ring-chart'
import { ChartTooltip } from '@/components/charts/tooltip'
import { CardContent, CardFooter } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { formatMetricLabel } from '@/lib/geo-chart'
import { formatNumber } from '@/lib/number'
import { cn } from '@/lib/utils'
import type { MetricItem } from '@/types'

const CHART_PALETTE_VARS = [
  'var(--chart-1)',
  'var(--chart-2)',
  'var(--chart-3)',
  'var(--chart-4)',
  'var(--chart-5)',
] as const

export function MetricCardSkeleton() {
  return (
    <>
      <div className="h-[364px] overflow-hidden">
        <div className="flex h-12 items-center justify-between px-4">
          <Skeleton className="h-4 w-32 rounded-full" />
          <Skeleton className="h-4 w-20 rounded-full" />
        </div>
        <div className="h-[316px] overflow-hidden">
          {Array.from({ length: 7 }, (_, index) => (
            <div key={index} className="space-y-2 border-b px-4 py-2">
              <div className="flex items-center justify-between gap-3">
                <Skeleton className="h-4 w-2/5" />
                <Skeleton className="h-4 w-20 shrink-0" />
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
            </div>
          ))}
        </div>
      </div>
      <CardFooter>
        <Skeleton className="h-9 w-full rounded-md" />
      </CardFooter>
    </>
  )
}

export function MetricBarView({
  items,
  type,
  canFilter,
  onSelect,
}: {
  items: MetricItem[]
  type: string
  canFilter: boolean
  onSelect: (rawName: string) => void
}) {
  const { t, i18n } = useTranslation()
  const barData = items.map((item) => ({
    label: formatMetricLabel(item.name, type, i18n.language, t('dashboard.none')),
    rawName: item.name,
    count: item.count,
  }))

  return (
    <CardContent className="flex flex-1 flex-col justify-center gap-3 py-4">
      <BarChart
        data={barData}
        xDataKey="label"
        orientation="horizontal"
        aspectRatio="4 / 3"
        margin={{ top: 8, right: 16, bottom: 8, left: 8 }}
        barGap={0.28}
        animationDuration={500}
      >
        <Bar dataKey="count" fill="var(--chart-1)" lineCap={4} />
        <ChartTooltip
          showDatePill={false}
          showDots={false}
          rows={(point) => [
            {
              color: 'var(--chart-1)',
              label:
                typeof point.label === 'string' || typeof point.label === 'number'
                  ? String(point.label)
                  : '',
              value: formatNumber(Number(point.count ?? 0), i18n.language),
            },
          ]}
        />
      </BarChart>
      <div className="space-y-1">
        {items.map((item, idx) => (
          <button
            key={`${item.name}-${idx}`}
            type="button"
            disabled={!canFilter}
            onClick={() => onSelect(item.name)}
            className="flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-muted/60 disabled:cursor-default"
          >
            <span className="truncate text-foreground">
              {formatMetricLabel(item.name, type, i18n.language, t('dashboard.none'))}
            </span>
            <span className="shrink-0 font-mono text-muted-foreground tabular-nums">
              {formatNumber(item.count, i18n.language)} ({item.percent ?? 0}%)
            </span>
          </button>
        ))}
      </div>
    </CardContent>
  )
}

export function MetricRingView({
  items,
  totalCount,
  type,
  canFilter,
  onSelect,
}: {
  items: MetricItem[]
  totalCount: number
  type: string
  canFilter: boolean
  onSelect: (rawName: string) => void
}) {
  const { t, i18n } = useTranslation()
  const [hoveredRingIndex, setHoveredRingIndex] = useState<number | null>(null)
  const maxVal = Math.max(totalCount, 1)
  const ringData = items.map((item, idx) => ({
    label: formatMetricLabel(item.name, type, i18n.language, t('dashboard.none')),
    rawName: item.name,
    value: item.count,
    maxValue: maxVal,
    color: CHART_PALETTE_VARS[idx % CHART_PALETTE_VARS.length],
  }))

  return (
    <CardContent className="flex flex-1 flex-col items-center justify-center gap-3 py-4">
      <RingChart
        data={ringData}
        size={168}
        strokeWidth={9}
        ringGap={4}
        baseInnerRadius={42}
        animationDuration={600}
        hoveredIndex={hoveredRingIndex}
        onHoverChange={setHoveredRingIndex}
      >
        {ringData.map((item, index) => (
          <Ring key={`${item.rawName}-${index}`} index={index} color={item.color} />
        ))}
        <RingCenter defaultLabel={t('dashboard.visits')} />
      </RingChart>

      <div className="w-full space-y-1">
        {ringData.map((item, index) => (
          <button
            key={`${item.rawName}-${index}`}
            type="button"
            disabled={!canFilter}
            onMouseEnter={() => setHoveredRingIndex(index)}
            onMouseLeave={() => setHoveredRingIndex(null)}
            onClick={() => onSelect(item.rawName)}
            className={cn(
              'flex w-full items-center justify-between gap-2 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-muted/60 disabled:cursor-default',
              hoveredRingIndex === index && 'bg-muted/60',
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
              {formatNumber(item.value, i18n.language)}
            </span>
          </button>
        ))}
      </div>
    </CardContent>
  )
}
