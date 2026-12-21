import { useId, useMemo, useState } from 'react'

import { cn } from '@/lib/utils'
import { formatNumberCount, type SparklinePoint } from '~/lib/stats'

export interface SparklineChartProps {
  points: SparklinePoint[]
  locale: string
  ariaLabel: string
  visitsLabel: string
  emptyLabel: string
  height?: number
  className?: string
}

const VIEWBOX_WIDTH = 320

export function SparklineChart({
  points,
  locale,
  ariaLabel,
  visitsLabel,
  emptyLabel,
  height = 68,
  className,
}: SparklineChartProps) {
  const gradientId = useId()
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null)

  const geometry = useMemo(() => {
    const padX = 4
    const padTop = 8
    const padBottom = 6
    const usableW = VIEWBOX_WIDTH - padX * 2
    const usableH = height - padTop - padBottom

    const maxVal = points.reduce((max, p) => Math.max(max, p.visits), 0)
    const total = points.reduce((sum, p) => sum + p.visits, 0)
    const denominator = Math.max(points.length - 1, 1)

    const coords = points.map((point, index) => {
      const x = padX + (index / denominator) * usableW
      const ratio = maxVal > 0 ? point.visits / maxVal : 0
      const y = padTop + usableH * (1 - ratio)
      return { x, y, point }
    })

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ')

    const baselineY = (padTop + usableH).toFixed(1)
    const firstX = coords[0]?.x.toFixed(1) ?? String(padX)
    const lastX = coords.at(-1)?.x.toFixed(1) ?? String(VIEWBOX_WIDTH - padX)
    const areaPath = coords.length
      ? `${linePath} L ${lastX} ${baselineY} L ${firstX} ${baselineY} Z`
      : ''

    return { coords, linePath, areaPath, total, maxVal, baselineY: padTop + usableH }
  }, [points, height])

  const activeCoord = hoveredIndex !== null ? geometry.coords[hoveredIndex] : undefined
  const firstLabel = points[0]?.label
  const lastLabel = points.at(-1)?.label

  if (!points.length || geometry.total === 0) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-md border border-dashed border-border text-xs text-muted-foreground',
          className,
        )}
        style={{ height }}
      >
        {emptyLabel}
      </div>
    )
  }

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="flex h-4 items-center justify-between text-[11px] text-muted-foreground">
        {activeCoord ? (
          <>
            <span>{activeCoord.point.label}</span>
            <span className="font-mono font-medium text-foreground tabular-nums">
              {formatNumberCount(activeCoord.point.visits, locale)} {visitsLabel}
            </span>
          </>
        ) : (
          <>
            <span>{firstLabel}</span>
            <span>{lastLabel}</span>
          </>
        )}
      </div>
      <div className="relative w-full" style={{ height }}>
        <svg
          viewBox={`0 0 ${VIEWBOX_WIDTH} ${height}`}
          className="size-full overflow-visible"
          role="img"
          aria-label={ariaLabel}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0" />
            </linearGradient>
          </defs>

          <line
            x1="0"
            x2={VIEWBOX_WIDTH}
            y1={geometry.baselineY}
            y2={geometry.baselineY}
            stroke="var(--chart-grid)"
            strokeWidth="1"
          />

          <path d={geometry.areaPath} fill={`url(#${gradientId})`} />
          <path
            d={geometry.linePath}
            fill="none"
            stroke="var(--chart-1)"
            strokeWidth="1.75"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {activeCoord ? (
            <>
              <line
                x1={activeCoord.x}
                x2={activeCoord.x}
                y1="4"
                y2={geometry.baselineY}
                stroke="var(--chart-crosshair)"
                strokeDasharray="2 2"
                strokeWidth="1"
              />
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r="3.25"
                fill="var(--chart-1)"
                stroke="var(--background)"
                strokeWidth="1.5"
              />
            </>
          ) : null}
        </svg>

        <div className="absolute inset-0 flex">
          {geometry.coords.map((coord, index) => (
            <button
              key={coord.point.key}
              type="button"
              className="h-full flex-1 cursor-crosshair bg-transparent outline-none focus-visible:ring-1 focus-visible:ring-ring"
              aria-label={`${coord.point.label}: ${formatNumberCount(coord.point.visits, locale)} ${visitsLabel}`}
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex((cur) => (cur === index ? null : cur))}
              onFocus={() => setHoveredIndex(index)}
              onBlur={() => setHoveredIndex((cur) => (cur === index ? null : cur))}
            />
          ))}
        </div>
      </div>
    </div>
  )
}
