import { type PointerEvent, useId, useMemo, useState } from 'react'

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

const VIEWBOX_WIDTH = 320

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function buildSmoothPath(
  coords: Array<{ x: number; y: number }>,
  bounds: { minY: number; maxY: number },
): string {
  if (coords.length === 0) return ''
  if (coords.length === 1) return `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`

  let d = `M ${coords[0]!.x.toFixed(1)} ${coords[0]!.y.toFixed(1)}`
  for (let i = 0; i < coords.length - 1; i++) {
    const p0 = coords[i - 1] ?? coords[i]!
    const p1 = coords[i]!
    const p2 = coords[i + 1]!
    const p3 = coords[i + 2] ?? p2
    // Catmull-Rom to cubic Bezier with gentle 1/6 tension, clamped so spikes never overshoot the baseline.
    const cp1x = p1.x + (p2.x - p0.x) / 6
    const cp1y = clamp(p1.y + (p2.y - p0.y) / 6, bounds.minY, bounds.maxY)
    const cp2x = p2.x - (p3.x - p1.x) / 6
    const cp2y = clamp(p2.y - (p3.y - p1.y) / 6, bounds.minY, bounds.maxY)
    d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`
  }
  return d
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
  const uid = useId().replace(/:/g, '')
  const [activeIndex, setActiveIndex] = useState<number | null>(null)

  const geometry = useMemo(() => {
    const padX = 4
    const padTop = 8
    const padBottom = 6
    const usableW = VIEWBOX_WIDTH - padX * 2
    const usableH = height - padTop - padBottom

    const maxVal = points.reduce((max, p) => Math.max(max, p.visits, p.visitors), 0)
    const total = points.reduce((sum, p) => sum + p.visits, 0)
    const hasVisitors = points.some((p) => p.visitors > 0)
    const denominator = Math.max(points.length - 1, 1)

    const coords = points.map((point, index) => {
      const x = padX + (index / denominator) * usableW
      const visitsY = padTop + usableH * (1 - (maxVal > 0 ? point.visits / maxVal : 0))
      const visitorsY = padTop + usableH * (1 - (maxVal > 0 ? point.visitors / maxVal : 0))
      return { x, y: visitsY, visitorsY, point }
    })

    const baselineY = padTop + usableH
    const yBounds = { minY: padTop, maxY: baselineY }
    const linePath = buildSmoothPath(
      coords.map((c) => ({ x: c.x, y: c.y })),
      yBounds,
    )
    const visitorsPath = hasVisitors
      ? buildSmoothPath(
          coords.map((c) => ({ x: c.x, y: c.visitorsY })),
          yBounds,
        )
      : ''
    const firstX = coords[0]?.x.toFixed(1) ?? String(padX)
    const lastX = coords.at(-1)?.x.toFixed(1) ?? String(VIEWBOX_WIDTH - padX)
    const areaPath = coords.length
      ? `${linePath} L ${lastX} ${baselineY.toFixed(1)} L ${firstX} ${baselineY.toFixed(1)} Z`
      : ''

    return { coords, linePath, visitorsPath, areaPath, total, hasVisitors, baselineY }
  }, [points, height])

  const activeCoord = activeIndex !== null ? geometry.coords[activeIndex] : undefined
  const firstLabel = points[0]?.label
  const lastLabel = points.at(-1)?.label
  const lastCoord = geometry.coords.at(-1)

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

  function handlePointerMove(event: PointerEvent<HTMLDivElement>) {
    const rect = event.currentTarget.getBoundingClientRect()
    if (rect.width <= 0) return
    const ratio = Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width))
    const nextIndex = Math.round(ratio * (geometry.coords.length - 1))
    setActiveIndex(nextIndex)
  }

  return (
    <div className={cn('flex flex-col gap-1', className)}>
      <div className="flex h-4 items-center justify-between gap-2 text-[11px] text-muted-foreground">
        {activeCoord ? (
          <>
            <span className="truncate">{activeCoord.point.label}</span>
            <span className="flex shrink-0 items-center gap-2 font-mono font-medium text-foreground tabular-nums">
              <span className="inline-flex items-center gap-1">
                <span className="size-1.5 rounded-full bg-chart-1" aria-hidden="true" />
                {formatNumberCount(activeCoord.point.visits, locale)} {visitsLabel}
              </span>
              {geometry.hasVisitors && visitorsLabel ? (
                <span className="inline-flex items-center gap-1 text-muted-foreground">
                  <span className="size-1.5 rounded-full bg-chart-2" aria-hidden="true" />
                  {formatNumberCount(activeCoord.point.visitors, locale)}
                </span>
              ) : null}
            </span>
          </>
        ) : (
          <>
            <span>{firstLabel}</span>
            <span>{lastLabel}</span>
          </>
        )}
      </div>

      {/* Single native range input provides full keyboard scrubbing with one tab stop. */}
      <div
        className="relative w-full cursor-crosshair rounded-sm has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
        style={{ height }}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => setActiveIndex(null)}
      >
        <input
          type="range"
          min={0}
          max={Math.max(0, geometry.coords.length - 1)}
          step={1}
          value={activeIndex ?? Math.max(0, geometry.coords.length - 1)}
          aria-label={ariaLabel}
          aria-valuetext={
            activeCoord
              ? `${activeCoord.point.label}: ${formatNumberCount(activeCoord.point.visits, locale)} ${visitsLabel}`
              : undefined
          }
          className="absolute inset-0 z-10 size-full cursor-crosshair opacity-0"
          onChange={(event) => setActiveIndex(Number(event.target.value))}
          onFocus={() => setActiveIndex((cur) => cur ?? Math.max(0, geometry.coords.length - 1))}
          onBlur={() => setActiveIndex(null)}
        />
        <svg
          viewBox={`0 0 ${VIEWBOX_WIDTH} ${height}`}
          className="pointer-events-none size-full overflow-visible"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={`spark-${uid}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.26" />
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

          <path d={geometry.areaPath} fill={`url(#spark-${uid})`} />
          {geometry.visitorsPath ? (
            <path
              d={geometry.visitorsPath}
              fill="none"
              stroke="var(--chart-2)"
              strokeOpacity="0.75"
              strokeWidth="1.25"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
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
              {geometry.hasVisitors ? (
                <circle
                  cx={activeCoord.x}
                  cy={activeCoord.visitorsY}
                  r="2.75"
                  fill="var(--chart-2)"
                  stroke="var(--background)"
                  strokeWidth="1.25"
                />
              ) : null}
              <circle
                cx={activeCoord.x}
                cy={activeCoord.y}
                r="3.25"
                fill="var(--chart-1)"
                stroke="var(--background)"
                strokeWidth="1.5"
              />
            </>
          ) : lastCoord ? (
            <circle
              cx={lastCoord.x}
              cy={lastCoord.y}
              r="2.5"
              fill="var(--chart-1)"
              stroke="var(--background)"
              strokeWidth="1.25"
            />
          ) : null}
        </svg>
      </div>
    </div>
  )
}
