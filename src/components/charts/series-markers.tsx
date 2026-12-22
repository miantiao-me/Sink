"use client";

import { useReducedMotion } from "motion/react";
import { type ReactNode, useCallback, useMemo } from "react";
import { clipRevealTransition } from "./animation";
import {
  type ChartHoverContextValue,
  defaultScatterColors,
  useChartHover,
  useChartHoverSelector,
  useChartStable,
  useSettledYScale,
  useYScale,
} from "./chart-context";
import { useChartLegendHover } from "./chart-legend-hover";
import { DATA_MORPH_CSS_EASE } from "./motion-utils";
import {
  getSeriesMarkerVisualExtent,
  SeriesPointMarker,
  type SeriesPointMarkerStyle,
  StaticSeriesPointMarker,
} from "./series-point-marker";

export interface SeriesMarkersProps extends SeriesPointMarkerStyle {
  dataKey: string;
  /** Marker fill color. Defaults to series stroke or chart palette color. */
  fill?: string;
  /** Whether to animate markers with clip reveal. Default: true */
  animate?: boolean;
  /**
   * Optional per-point pixel offset (e.g. scatter jitter). Must be
   * deterministic for a given `(index, seriesIndex)` pair.
   */
  getPointOffset?: (
    index: number,
    seriesIndex: number
  ) => { x: number; y: number };
  /**
   * After the reveal, place points on the settled y-scale and glide them to
   * new positions when `data` changes (CSS transform transition, no JS per
   * frame). Used by `Scatter`. Default: false
   */
  morphOnDataChange?: boolean;
  /**
   * Enter choreography.
   * - `"sweep"` — left → right with the line clip reveal (line / area markers)
   * - `"bloom"` — radiate out from the plot centre with a short lift (scatter)
   * Default: `"sweep"`
   */
  entrance?: SeriesMarkersEntrance;
}

export type SeriesMarkersEntrance = "sweep" | "bloom";

/*
 * Scatter "bloom" entrance — tuned in /lab/scatter-entrance at the default
 * 1100ms chart duration, stored as fractions of it so the whole entrance
 * (spread + per-dot) always lands before the chart hands off to static
 * markers (0.5 + 0.31 = 0.81 of `animationDuration`).
 */
const BLOOM_SPREAD_RATIO = 0.5;
const BLOOM_DURATION_RATIO = 0.31;
/** Seeded randomness mixed into the radial order so rings don't look stamped. */
const BLOOM_ORDER_JITTER = 0.15;
const BLOOM_EASING = "cubic-bezier(0.25, 1, 0.5, 1)";
/** Dots rise into place from this many px below. */
const BLOOM_OFFSET_Y = 4;

/** Deterministic [0, 1) per point. */
function pointHash(seriesIndex: number, index: number): number {
  const v =
    Math.sin(seriesIndex * 78.233 + index * 37.719 + 4127) * 43_758.5453;
  return v - Math.floor(v);
}

/**
 * Start delay (s) for a bloom entrance: distance from the plot centre, a
 * little jitter, then an ease-out stagger so the reveal builds towards the
 * edges instead of trailing off.
 */
function bloomDelay(
  cx: number,
  cy: number,
  innerWidth: number,
  innerHeight: number,
  seriesIndex: number,
  index: number,
  spreadSec: number
): number {
  const halfW = innerWidth / 2;
  const halfH = innerHeight / 2;
  const maxDist = Math.max(1, Math.hypot(halfW, halfH));
  const dist = Math.min(1, Math.hypot(cx - halfW, cy - halfH) / maxDist);
  const order =
    (1 - BLOOM_ORDER_JITTER) * dist +
    BLOOM_ORDER_JITTER * pointHash(seriesIndex, index);
  return (1 - (1 - order) * (1 - order)) * spreadSec;
}

interface PointAt {
  index: number;
  cx: number;
  cy: number;
  revealDelay: number;
}

interface MarkerStyle {
  fill: string;
  stroke: string;
  strokeWidth: number;
  ringGap: number;
  outlineWidth: number;
  outlineColor?: string;
  radius: number;
}

export function SeriesMarkers({
  dataKey,
  fill,
  stroke,
  strokeWidth = 2,
  ringGap = 2,
  outlineWidth = 0,
  outlineColor,
  radius = 5,
  animate = true,
  fadeOnHover = true,
  inactiveOpacity = 0.5,
  inactiveBlur = 2,
  enterBlur = 2,
  showActiveHighlight = true,
  getPointOffset,
  morphOnDataChange = false,
  entrance = "sweep",
}: SeriesMarkersProps) {
  // Stable slice only. Hover-driven dim + active-highlight live in the inner
  // <SeriesMarkersDimWrapper> / <SeriesMarkersActiveHighlight> components, so
  // mouse motion does not re-render the full point grid.
  const {
    data,
    xScale,
    innerWidth,
    enterTransition,
    animationDuration,
    revealEpoch,
    isLoaded,
    xAccessor,
    lines,
    yDomainTweenDuration,
    innerHeight,
  } = useChartStable();
  const reducedMotion = useReducedMotion();

  const seriesIndex = useMemo(() => {
    const index = lines.findIndex((line) => line.dataKey === dataKey);
    return index >= 0 ? index : 0;
  }, [lines, dataKey]);

  const seriesConfig = lines[seriesIndex];
  const liveYScale = useYScale(seriesConfig?.yAxisId);
  const settledYScale = useSettledYScale(seriesConfig?.yAxisId);
  const yScale = morphOnDataChange ? settledYScale : liveYScale;
  const seriesColor =
    defaultScatterColors[seriesIndex % defaultScatterColors.length] ??
    defaultScatterColors[0];

  const resolvedFill = fill ?? seriesConfig?.stroke ?? seriesColor;
  const resolvedStroke = stroke ?? resolvedFill;

  const visualExtent = useMemo(
    () =>
      getSeriesMarkerVisualExtent({
        radius,
        strokeWidth,
        ringGap,
        outlineWidth,
        showActiveHighlight,
      }),
    [radius, strokeWidth, ringGap, outlineWidth, showActiveHighlight]
  );

  const revealDurationSec =
    clipRevealTransition(enterTransition).duration ?? animationDuration / 1000;
  const isBloom = entrance === "bloom";
  const bloomSpreadSec = (animationDuration / 1000) * BLOOM_SPREAD_RATIO;
  const enterDuration = isBloom
    ? (animationDuration / 1000) * BLOOM_DURATION_RATIO
    : 0.5;
  const isRevealing = animate && !isLoaded;

  // Stacked areas plot at their cumulative top (`plotKey`), not the raw value.
  const plotKey = seriesConfig?.plotKey ?? dataKey;
  const getY = useCallback(
    (d: Record<string, unknown>) => {
      const value = d[plotKey];
      return typeof d[dataKey] === "number" && typeof value === "number"
        ? (yScale(value) ?? 0)
        : null;
    },
    [dataKey, plotKey, yScale]
  );

  const points = useMemo<PointAt[]>(
    () =>
      data.flatMap((d, index) => {
        const cy = getY(d);
        if (cy === null) {
          return [];
        }
        const offset = getPointOffset?.(index, seriesIndex);
        const cx = (xScale(xAccessor(d)) ?? 0) + (offset?.x ?? 0);
        const pointY = cy + (offset?.y ?? 0);
        let revealDelay = 0;
        if (innerWidth > 0 && isRevealing) {
          revealDelay = isBloom
            ? bloomDelay(
                cx,
                pointY,
                innerWidth,
                innerHeight,
                seriesIndex,
                index,
                bloomSpreadSec
              )
            : (Math.max(0, cx - visualExtent) / innerWidth) * revealDurationSec;
        }

        return [{ index, cx, cy: pointY, revealDelay }];
      }),
    [
      data,
      getY,
      xScale,
      xAccessor,
      innerWidth,
      innerHeight,
      isRevealing,
      isBloom,
      bloomSpreadSec,
      revealDurationSec,
      visualExtent,
      getPointOffset,
      seriesIndex,
    ]
  );

  // Memo so the inner <SeriesMarkersActiveHighlight> sees a stable prop and
  // can be cheaply re-rendered on hover without re-creating the spread.
  const markerStyle = useMemo<MarkerStyle>(
    () => ({
      fill: resolvedFill,
      stroke: resolvedStroke,
      strokeWidth,
      ringGap,
      outlineWidth,
      outlineColor,
      radius,
    }),
    [
      resolvedFill,
      resolvedStroke,
      strokeWidth,
      ringGap,
      outlineWidth,
      outlineColor,
      radius,
    ]
  );

  if (isRevealing) {
    return (
      <g>
        {points.map((point) => (
          <SeriesPointMarker
            cx={point.cx}
            cy={point.cy}
            dataKey={dataKey}
            enterBlur={enterBlur}
            enterDuration={enterDuration}
            enterEasing={isBloom ? BLOOM_EASING : undefined}
            enterOffsetY={isBloom ? BLOOM_OFFSET_Y : 0}
            index={point.index}
            key={`${dataKey}-${point.index}`}
            revealDelay={point.revealDelay}
            revealEpoch={revealEpoch ?? 0}
            {...markerStyle}
          />
        ))}
      </g>
    );
  }

  // Stable base layer — its children come from the parent and stay
  // referentially identical when the dim wrapper re-renders for hover.
  // Plain dots render as bare circles (no component per point) — same
  // output as `StaticSeriesPointMarker`, a fraction of the mount cost.
  const plainDots = strokeWidth <= 0 && outlineWidth <= 0;
  const glide =
    morphOnDataChange && animate && !reducedMotion && yDomainTweenDuration > 0
      ? {
          transition: `transform ${yDomainTweenDuration}ms ${DATA_MORPH_CSS_EASE}`,
        }
      : null;
  const baseMarkers = points.map((point) => {
    const key = `${dataKey}-${point.index}`;
    if (glide) {
      // Positioned by a CSS transform so a data change glides without a
      // React render per frame.
      return (
        <g
          key={key}
          style={{
            ...glide,
            transform: `translate(${point.cx}px, ${point.cy}px)`,
          }}
        >
          {plainDots ? (
            <circle fill={resolvedFill} r={radius} />
          ) : (
            <StaticSeriesPointMarker cx={0} cy={0} {...markerStyle} />
          )}
        </g>
      );
    }
    return plainDots ? (
      <circle
        cx={point.cx}
        cy={point.cy}
        fill={resolvedFill}
        key={key}
        r={radius}
      />
    ) : (
      <StaticSeriesPointMarker
        cx={point.cx}
        cy={point.cy}
        key={key}
        {...markerStyle}
      />
    );
  });
  const activeScale = showActiveHighlight ? 1.35 : 1;

  return (
    <g>
      <SeriesMarkersDimWrapper
        enabled={fadeOnHover}
        inactiveBlur={inactiveBlur}
        inactiveOpacity={inactiveOpacity}
        seriesIndex={seriesIndex}
      >
        {baseMarkers}
      </SeriesMarkersDimWrapper>
      <SeriesMarkersActiveHighlight
        activeScale={activeScale}
        dataKey={dataKey}
        enabled={fadeOnHover}
        markerStyle={markerStyle}
        points={points}
      />
    </g>
  );
}

SeriesMarkers.displayName = "SeriesMarkers";

interface SeriesMarkersDimWrapperProps {
  enabled: boolean;
  inactiveOpacity: number;
  inactiveBlur: number;
  seriesIndex: number;
  children: ReactNode;
}

/**
 * Wraps the stable point grid with hover-driven opacity + blur. Subscribes to
 * hover internally so the grid (passed as `children`) keeps a stable reference
 * and React skips reconciling it when this wrapper re-renders.
 */
const selectIsTooltipShown = (hover: ChartHoverContextValue) =>
  hover.tooltipData !== null;

function SeriesMarkersDimWrapper({
  enabled,
  inactiveOpacity,
  inactiveBlur,
  seriesIndex,
  children,
}: SeriesMarkersDimWrapperProps) {
  const isHovered = useChartHoverSelector(selectIsTooltipShown);
  const { hoveredIndex: legendHoveredIndex } = useChartLegendHover();
  const isLegendDimmed =
    legendHoveredIndex !== null && legendHoveredIndex !== seriesIndex;
  const dimBase = enabled && (isHovered || isLegendDimmed);
  return (
    <g
      opacity={dimBase ? inactiveOpacity : 1}
      style={{
        transition: "opacity 0.15s ease-in-out, filter 0.15s ease-in-out",
        filter:
          dimBase && inactiveBlur > 0 ? `blur(${inactiveBlur}px)` : "none",
      }}
    >
      {children}
    </g>
  );
}

interface SeriesMarkersActiveHighlightProps {
  dataKey: string;
  enabled: boolean;
  points: PointAt[];
  markerStyle: MarkerStyle;
  activeScale: number;
}

/**
 * Renders the scaled "active" marker on top of the base grid. Subscribes to
 * hover internally; the parent doesn't re-render on cursor motion.
 */
function SeriesMarkersActiveHighlight({
  dataKey,
  enabled,
  points,
  markerStyle,
  activeScale,
}: SeriesMarkersActiveHighlightProps) {
  const { tooltipData } = useChartHover();
  if (!enabled || tooltipData === null) {
    return null;
  }
  // Nearest-point hover (jittered scatter): only the hovered series' point.
  if (
    tooltipData.activeDataKey !== undefined &&
    tooltipData.activeDataKey !== dataKey
  ) {
    return null;
  }
  const activePoint = points.find((point) => point.index === tooltipData.index);
  if (!activePoint) {
    return null;
  }
  return (
    <StaticSeriesPointMarker
      cx={activePoint.cx}
      cy={activePoint.cy}
      scale={activeScale}
      {...markerStyle}
    />
  );
}

export default SeriesMarkers;
