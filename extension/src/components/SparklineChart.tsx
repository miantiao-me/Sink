import { useState } from 'react'

import { AreaSparkline, LineSparkline } from '@/components/charts/sparkline'
import { cn } from '@/lib/utils'
import { formatNumberCount, type SparklinePoint } from '~/lib/stats'

export interface SparklineChartProps {
  points: SparklinePoint[]
  locale: string
  ariaLabel: string
  visitsLabel: string
  visitorsLabel?: string
  emptyLabel: string
  height?: number
  className?: string
}

export function SparklineChart({
  points,
  locale,
  ariaLabel,
  visitsLabel,
  visitorsLabel,
  emptyLabel,
  height = 68,
  className,
}: SparklineChartProps) {
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const active = activeIndex === null ? undefined : points[activeIndex]
  const hasVisitors = points.some((point) => point.visitors > 0)
  const max = points.reduce((peak, point) => Math.max(peak, point.visits, point.visitors), 0)
  const lastIndex = points.length - 1
  const series = {
    data: points,
    height,
    interactive: false,
    padding: 4,
    animationDuration: 500,
    yDomain: [0, max] as [number, number],
    hoverIndex: active ? activeIndex : null,
  }

  if (!points.some((point) => point.visits > 0)) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-md border border-dashed border-border px-2 text-center text-xs text-muted-foreground',
          className,
        )}
        style={{ height: height + 20 }}
      >
        {emptyLabel}
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="flex h-4 items-center justify-between gap-2 text-[11px] text-muted-foreground tabular-nums">
        {active ? (
          <>
            <span className="truncate">{active.label}</span>
            <span className="flex min-w-0 items-center gap-2 font-mono font-medium text-foreground tabular-nums">
              <span className="inline-flex min-w-0 items-center gap-1">
                <span className="size-1.5 shrink-0 rounded-full bg-chart-1" aria-hidden="true" />
                <span className="truncate">{formatNumberCount(active.visits, locale)}</span>
                <span className="sr-only">{visitsLabel}</span>
              </span>
              {hasVisitors && visitorsLabel ? (
                <span className="inline-flex min-w-0 items-center gap-1 text-muted-foreground">
                  <span className="size-1.5 shrink-0 rounded-full bg-chart-2" aria-hidden="true" />
                  <span className="truncate">{formatNumberCount(active.visitors, locale)}</span>
                  <span className="sr-only">{visitorsLabel}</span>
                </span>
              ) : null}
            </span>
          </>
        ) : (
          <>
            <span>{points[0]?.label}</span>
            <span>{points.at(-1)?.label}</span>
          </>
        )}
      </div>

      {/* Single native range input provides full keyboard scrubbing with one tab stop. */}
      <div
        className="relative isolate w-full cursor-crosshair rounded-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
        style={{ height }}
      >
        <input
          type="range"
          min={0}
          max={lastIndex}
          step={1}
          value={activeIndex ?? lastIndex}
          aria-label={ariaLabel}
          aria-valuetext={
            active
              ? `${active.label}: ${formatNumberCount(active.visits, locale)} ${visitsLabel}${hasVisitors && visitorsLabel ? ', ' + formatNumberCount(active.visitors, locale) + ' ' + visitorsLabel : ''}`
              : undefined
          }
          className="absolute inset-0 z-10 size-full cursor-crosshair opacity-0"
          onPointerMove={(event) => {
            const { left, width } = event.currentTarget.getBoundingClientRect()
            const plotWidth = width - 2 * series.padding
            if (plotWidth <= 0) return
            const fraction = (event.clientX - left - series.padding) / plotWidth
            setActiveIndex(Math.round(Math.min(1, Math.max(0, fraction)) * lastIndex))
          }}
          onPointerLeave={() => setActiveIndex(null)}
          onChange={(event) => setActiveIndex(Number(event.target.value))}
          onFocus={() => setActiveIndex((cur) => cur ?? lastIndex)}
          onBlur={() => setActiveIndex(null)}
        />
        <div aria-hidden="true" className="pointer-events-none absolute inset-0">
          <AreaSparkline
            {...series}
            dataKey="visits"
            color="var(--chart-1)"
            fillOpacity={0.26}
            endDot
            crosshair="dashed"
          />
          {hasVisitors ? (
            <LineSparkline
              {...series}
              className="absolute inset-0"
              dataKey="visitors"
              color="var(--chart-2)"
              strokeWidth={1.25}
              crosshair={false}
            />
          ) : null}
        </div>
      </div>
    </div>
  )
}
