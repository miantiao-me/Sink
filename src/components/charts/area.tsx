"use client";

import { type CurveFactory, curveLinear, curveMonotoneX } from "d3-shape";

import { useCallback, useId, useMemo, useRef, useState } from "react";
import { AreaGradientDefs } from "./area-gradient-defs";
import {
  chartCssVars,
  useChartStable,
  useSettledYScale,
  useYScale,
} from "./chart-context";
import type { ChartPhase, LoadingStyle } from "./chart-phase";
import {
  areaDitherPath,
  type DitherOptions,
  resolveDither,
} from "./dither/dither-core";
import { type FadeEdges, resolveFadeSides } from "./fade-edges";
import {
  type LineLoadingPulseMode,
  LineLoadingPulseStroke,
  resolveLineLoadingPulseMode,
} from "./line-loading-pulse";
import { LINE_LOADING_LOOP_PAUSE_MS } from "./line-loading-timing";
import { areaClosedD, LinePath } from "./line-path";
import { LineLoadingSweep } from "./loading-sweep";
import {
  resolveDashTailBounds,
  usePathStrokeMetrics,
} from "./path-stroke-utils";
import { SeriesDashTailOverlay } from "./series-dash-tail-overlay";
import { SeriesHighlightLayer } from "./series-highlight-layer";
import { SeriesHoverDim } from "./series-hover-dim";
import { SeriesMarkers } from "./series-markers";
import { seriesPathFromPoints } from "./series-path-utils";
import type { SeriesPointMarkerStyle } from "./series-point-marker";
import {
  type DisplayedSeriesPath,
  useAnimatedSeriesPath,
} from "./use-animated-series-path";

/**
 * Closed area `d` for one data-morph frame: the animated top edge, then back
 * along the animated base edge (stacked) or the plot floor.
 */
const NO_ROWS: Record<string, unknown>[] = [];

function morphAreaD(
  top: DisplayedSeriesPath,
  base: DisplayedSeriesPath | null,
  floor: number,
  curve: CurveFactory
): string {
  const topPoints = top.points.filter((point) => !point.gap);
  if (topPoints.length === 0) {
    return "";
  }
  const topD = seriesPathFromPoints(
    topPoints,
    top.polyline ? curveLinear : curve
  );
  const basePoints = base?.points.filter((point) => !point.gap) ?? [];
  if (basePoints.length === 0) {
    const first = topPoints[0]?.x ?? 0;
    const last = topPoints.at(-1)?.x ?? 0;
    return `${topD}L${last},${floor}L${first},${floor}Z`;
  }
  const baseD = seriesPathFromPoints(
    [...basePoints].reverse(),
    base?.polyline ? curveLinear : curve
  );
  return `${topD}L${baseD.slice(1)}Z`;
}

export interface AreaProps {
  /** Key in data to use for y values */
  dataKey: string;
  /** Y-scale group id (Recharts `yAxisId`). Default: `"left"`. */
  yAxisId?: string | number;
  /** Fill color for the area gradient start. Default: var(--chart-line-primary) */
  fill?: string;
  /** Fill opacity at the top of the area. Default: 0.4 */
  fillOpacity?: number;
  /** Stroke color for the line. Default: same as fill */
  stroke?: string;
  /** Stroke width. Default: 2 */
  strokeWidth?: number;
  /** Curve function. Default: curveMonotoneX */
  curve?: CurveFactory;
  /** Whether to animate the area. Default: true */
  animate?: boolean;
  /** Whether to show the stroke line. Default: true */
  showLine?: boolean;
  /** Whether to show highlight segment on hover. Default: true */
  showHighlight?: boolean;
  /** Gradient opacity at bottom (0 = fully transparent). Default: 0 */
  gradientToOpacity?: number;
  /**
   * Vertical extent of the fill gradient (0–1). `1` fades across the full
   * height; lower values compress the gradient toward the top.
   */
  gradientSpan?: number;
  /**
   * Fade the area fill (and stroke) toward transparent at the chart edges.
   * - `true` fades both edges, `false` disables the fade entirely.
   * - `"left"` / `"right"` fades only that side — useful when the opposite
   *   edge butts up against another element you don't want to fade into.
   * - `{ left, right }` sets each side's fade zone as % of the plot width
   *   (0–50); `0` turns that side off. The presets use 15%.
   * Default: false
   */
  fadeEdges?: FadeEdges;
  /**
   * Fade the fill out over the bottom N% of the area height (0–100). `100`
   * fades across the full height, `0` keeps the fill flat. When set, it
   * replaces `gradientToOpacity` / `gradientSpan`.
   */
  fadeBottom?: number;
  /** Render scatter-style circle markers at each data point. Default: false */
  showMarkers?: boolean;
  /** Marker styling (same options as Scatter). */
  markers?: SeriesPointMarkerStyle;
  /** Show smart formatted values above data points. Default: false. */
  showValue?: boolean;
  /** Preferred minimum labels per series, subject to available space. Default: 2. */
  valueLabelMinCount?: number;
  /** Maximum labels per series. Zero hides labels; omitted uses available width. */
  valueLabelMaxCount?: number;
  /** Format values displayed above data points. */
  valueLabelFormatter?: (value: number) => string;
  /** Text color for values displayed above data points. Default: same as stroke. */
  valueLabelColor?: string;
  /** Fade value labels with the chart edges. Default: false. */
  fadeValueLabels?: boolean;
  /**
   * Data index from which the line stroke becomes dashed (inclusive).
   * Useful for projecting incomplete periods, e.g. dashed from yesterday through today.
   */
  dashFromIndex?: number;
  /** Dash pattern for the tail segment when `dashFromIndex` is set. Default: "6,4" */
  dashArray?: string;
  /**
   * Join the area across rows whose value is missing (`null`, `undefined`,
   * `NaN`). `false` leaves a gap there instead. Default: true
   */
  connectNulls?: boolean;
  /** Pulse stroke color while chart is loading. Default: var(--foreground) */
  loadingStroke?: string;
  /** Pulse stroke opacity while chart is loading. Default: 0.5 */
  loadingStrokeOpacity?: number;
  /**
   * Show the loading pulse overlay. Default: follows chart loading phase.
   * Set `false` to disable even during loading.
   */
  loading?: boolean;
  /** Override pulse animation mode (loop / exit / enter). */
  loadingPulseMode?: LineLoadingPulseMode;
  /**
   * Loading animation while the chart is in loading status: the default
   * traveling `"pulse"`, or a diagonal `"sweep"` shimmer across the skeleton
   * area. Default: `"pulse"`.
   */
  loadingStyle?: LoadingStyle;
  /**
   * Dither the fill: dense under the curve, breaking into pixels toward the
   * baseline, over a faint tint of `fill` (`tint`, which replaces
   * `fillOpacity`). `true` uses the defaults; pass options to tune it.
   */
  dither?: boolean | AreaDitherOptions;
}

export interface AreaDitherOptions extends DitherOptions {
  /**
   * 0 → density follows height in the plot (tall regions dense, the low tail
   * sparse); 1 → density follows depth under the curve (always solid right
   * under the line). Default: 0.35
   */
  relative?: number;
}

function useAreaLoadingPulseState(
  chartPhase: ChartPhase,
  loading: boolean | undefined,
  loadingPulseMode: LineLoadingPulseMode | undefined,
  notifyLoadingPulseComplete?: () => void
) {
  const phasePulseMode = resolveLineLoadingPulseMode(chartPhase);
  const pulseMode =
    loading === false
      ? null
      : (loadingPulseMode ?? (loading === true ? "loop" : phasePulseMode));
  const showLoadingPulse = pulseMode != null;
  const showSeriesContent =
    chartPhase === "revealing" ||
    chartPhase === "ready" ||
    chartPhase === "exitingReady";
  const [pulseEpoch, setPulseEpoch] = useState(0);

  const handleLoadingPulseComplete = useCallback(() => {
    if (pulseMode === "loop") {
      window.setTimeout(() => {
        setPulseEpoch((epoch) => epoch + 1);
      }, LINE_LOADING_LOOP_PAUSE_MS);
      return;
    }
    notifyLoadingPulseComplete?.();
  }, [notifyLoadingPulseComplete, pulseMode]);

  return {
    handleLoadingPulseComplete,
    pulseMode,
    pulseEpoch,
    showLoadingPulse,
    showSeriesContent,
  };
}

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: mirrors Line series layout (fill, stroke, dash, markers, pulse)
export function Area({
  dataKey,
  yAxisId,
  fill = chartCssVars.linePrimary,
  fillOpacity = 0.4,
  stroke,
  strokeWidth = 2,
  curve = curveMonotoneX,
  animate = true,
  showLine = true,
  showHighlight = true,
  gradientToOpacity = 0,
  gradientSpan = 1,
  fadeEdges = false,
  fadeBottom,
  showMarkers = false,
  markers,
  dashFromIndex,
  dashArray = "6,4",
  connectNulls = true,
  loading,
  loadingStroke = chartCssVars.foreground,
  loadingStrokeOpacity = 0.5,
  loadingPulseMode,
  loadingStyle = "pulse",
  dither,
}: AreaProps) {
  // Stable slice only: hover state lives inside `<SeriesHoverDim>` and
  // `<SeriesHighlightLayer>` so this component (and its expensive
  // <SeriesDashTailOverlay> child) does not re-render on cursor motion.
  // The reveal-clip is now a single shared clipPath at the chart-shell
  // level (`time-series-chart-shell.tsx`); we no longer render a per-area
  // `<ChartRevealClip>` or read `revealEpoch` here.
  const {
    data,
    renderData,
    xScale,
    innerHeight,
    innerWidth,
    xAccessor,
    lines,
    chartPhase,
    notifyLoadingPulseComplete,
    yDomainTweenDuration,
  } = useChartStable();
  const yScale = useYScale(yAxisId);
  const settledYScale = useSettledYScale(yAxisId);
  const {
    handleLoadingPulseComplete,
    pulseMode,
    pulseEpoch,
    showLoadingPulse,
    showSeriesContent,
  } = useAreaLoadingPulseState(
    chartPhase,
    loading,
    loadingPulseMode,
    notifyLoadingPulseComplete
  );

  const seriesIndex = useMemo(() => {
    const index = lines.findIndex((line) => line.dataKey === dataKey);
    return index >= 0 ? index : 0;
  }, [lines, dataKey]);
  // Stacked areas (`AreaChart stacked`) draw between hidden edge keys.
  const seriesConfig = lines.find((line) => line.dataKey === dataKey);
  const plotKey = seriesConfig?.plotKey ?? dataKey;
  const baseKey = seriesConfig?.baseKey;

  // Data changes while resting morph the edges (same tween as `Line`)
  // instead of snapping; stacked areas morph their base edge too.
  const useDataTransitionPath = animate && chartPhase === "ready";
  const dataMorphOptions = {
    chartPhase,
    connectNulls,
    curve,
    durationMs: yDomainTweenDuration,
    innerWidth,
    renderData,
    settledYScale,
    xAccessor,
    xScale,
    yScale,
  };
  const { animatedPath: animatedTop, pathD: animatedTopD } =
    useAnimatedSeriesPath({
      ...dataMorphOptions,
      dataKey: plotKey,
      enabled: useDataTransitionPath,
      hoverKey: dataKey,
    });
  const { animatedPath: animatedBase } = useAnimatedSeriesPath({
    ...dataMorphOptions,
    dataKey: baseKey ?? plotKey,
    // Unstacked areas close onto the plot floor: nothing to track.
    renderData: baseKey == null ? NO_ROWS : renderData,
    enabled: useDataTransitionPath && baseKey != null,
  });
  const morphFrame = useDataTransitionPath && animatedTop != null;

  const pathRef = useRef<SVGPathElement>(null);
  const hasDashTail = resolveDashTailBounds(dashFromIndex, data.length);
  const { pathLength, pathD } = usePathStrokeMetrics(
    pathRef,
    [
      renderData,
      innerWidth,
      dashFromIndex,
      showLine,
      showSeriesContent,
      showLoadingPulse,
      morphFrame ? animatedTopD : null,
    ],
    // Only the dash tail and loading pulse read the metrics; outside the
    // resting "ready" phase keep measuring so a pulse starts on a fresh path.
    hasDashTail || showLoadingPulse || chartPhase !== "ready"
  );

  // Unique IDs for this area
  const uniqueId = useId();
  const gradientId = `area-gradient-${dataKey}-${uniqueId}`;
  const strokeGradientId = `area-stroke-gradient-${dataKey}-${uniqueId}`;
  const edgeMaskId = `area-edge-mask-${dataKey}-${uniqueId}`;
  const edgeGradientId = `${edgeMaskId}-gradient`;

  const isPatternFill = fill.startsWith("url(");
  const ditherConfig = useMemo(() => resolveDither(dither), [dither]);
  const ditherRelative =
    typeof dither === "object" ? (dither.relative ?? 0.35) : 0.35;
  const ditherClipId = `area-dither-clip-${dataKey}-${uniqueId}`;
  const solidFillOpacity = ditherConfig ? ditherConfig.tint : fillOpacity;
  const showSolidFill = isPatternFill || solidFillOpacity > 0;
  const showAreaFill = showSolidFill || ditherConfig !== null;
  const areaFill = isPatternFill ? fill : `url(#${gradientId})`;

  // Resolved stroke color (defaults to fill; pattern URLs need a real color)
  const resolvedStroke =
    stroke || (isPatternFill ? chartCssVars.linePrimary : fill);

  const getY = useCallback(
    (d: Record<string, unknown>) => {
      const value = d[plotKey];
      return typeof value === "number" ? (yScale(value) ?? 0) : 0;
    },
    [plotKey, yScale]
  );
  const getY0 = useMemo(
    () =>
      baseKey
        ? (d: Record<string, unknown>) => {
            const value = d[baseKey];
            return typeof value === "number" ? (yScale(value) ?? 0) : 0;
          }
        : undefined,
    [baseKey, yScale]
  );
  const isDefined = useCallback(
    (d: Record<string, unknown>) => {
      const value = d[dataKey];
      return typeof value === "number" && Number.isFinite(value);
    },
    [dataKey]
  );
  // Joining skips missing rows; gap mode keeps them and breaks the path.
  const pathData = useMemo(
    () => (connectNulls ? renderData.filter(isDefined) : renderData),
    [connectNulls, isDefined, renderData]
  );
  const defined = connectNulls ? undefined : isDefined;

  // The stroke gradient is only emitted when at least one edge fades, so fall
  // back to the resolved solid color otherwise — avoids an invalid url(#...).
  const fadeSides = resolveFadeSides(fadeEdges);
  const useViewportEdgeFade = fadeSides.any && !isPatternFill;
  let strokePaint = resolvedStroke;
  if (!useViewportEdgeFade && fadeSides.any) {
    strokePaint = `url(#${strokeGradientId})`;
  }
  const highlightEnabled =
    showHighlight && showLine && !showLoadingPulse && showSeriesContent;
  const showSeriesStroke = showSeriesContent && showLine;
  let visibleStroke = "transparent";
  if (showSeriesStroke && !hasDashTail) {
    visibleStroke = strokePaint;
  }
  const shouldMeasurePath = showLine && (showSeriesContent || showLoadingPulse);
  const showFill = showSeriesContent && showAreaFill;

  // Fill and stroke `d` only change with their inputs, so re-renders for
  // other reasons reuse them. Hidden layers skip the work, as before.
  const getX = useCallback(
    (d: Record<string, unknown>) => xScale(xAccessor(d)) ?? 0,
    [xAccessor, xScale]
  );
  const restingAreaPathD = useMemo(
    () =>
      showFill
        ? areaClosedD(pathData, {
            curve,
            defined,
            x: getX,
            y: getY,
            y0: getY0,
            yScale,
          })
        : "",
    [curve, defined, getX, getY, getY0, pathData, showFill, yScale]
  );
  const floorY = yScale.range()[0] ?? innerHeight;
  const areaPathD = useMemo(
    () =>
      morphFrame && animatedTop && showFill
        ? morphAreaD(animatedTop, animatedBase, floorY, curve)
        : restingAreaPathD,
    [
      animatedBase,
      animatedTop,
      curve,
      floorY,
      morphFrame,
      restingAreaPathD,
      showFill,
    ]
  );
  // The hook's `d` is the morph frame mid-tween and the resting stroke
  // otherwise (same points, curve and gaps as `linePathD`).
  const strokePathD = shouldMeasurePath ? animatedTopD : "";

  const ditherPathD = useMemo(() => {
    if (!(ditherConfig && showFill)) {
      return "";
    }
    const floor = Math.min(innerHeight, yScale(0) ?? innerHeight);
    const points = pathData.filter(isDefined).map((d) => ({
      x: getX(d),
      y: getY(d),
      y0: getY0 ? getY0(d) : floor,
    }));
    return areaDitherPath(points, {
      width: innerWidth,
      cell: ditherConfig.cell,
      gap: ditherConfig.gap,
      gamma: ditherConfig.gamma,
      matrix: ditherConfig.matrix,
      relative: ditherRelative,
    });
  }, [
    ditherConfig,
    ditherRelative,
    getX,
    getY,
    getY0,
    innerHeight,
    innerWidth,
    isDefined,
    pathData,
    showFill,
    yScale,
  ]);
  const ditherInk =
    ditherConfig?.color ?? (isPatternFill ? chartCssVars.linePrimary : fill);

  const seriesLayers = (
    <>
      {showFill && showSolidFill ? (
        <path d={areaPathD} fill={areaFill} />
      ) : null}
      {showFill && ditherPathD ? (
        <g data-slot="area-dither" pointerEvents="none">
          <clipPath id={ditherClipId}>
            <path d={areaPathD} />
          </clipPath>
          <path
            clipPath={`url(#${ditherClipId})`}
            d={ditherPathD}
            fill={ditherInk}
            shapeRendering="crispEdges"
          />
        </g>
      ) : null}

      {shouldMeasurePath ? (
        <>
          <LinePath
            d={strokePathD}
            innerRef={pathRef}
            stroke={visibleStroke}
            strokeLinecap="round"
            strokeWidth={strokeWidth}
          />
          {showSeriesStroke && hasDashTail ? (
            <SeriesDashTailOverlay
              dashArray={dashArray}
              dashFromIndex={dashFromIndex}
              data={data}
              innerHeight={innerHeight}
              innerWidth={innerWidth}
              pathD={pathD}
              pathLength={pathLength}
              stroke={strokePaint}
              strokeWidth={strokeWidth}
              xAccessor={xAccessor}
              xScale={xScale}
            />
          ) : null}
        </>
      ) : null}
    </>
  );

  // Sweep style owns all loading modes (loop + the exit/enter transitions),
  // drawing its own silhouette; the pulse covers the default style.
  const sweepLoading =
    showLoadingPulse && innerWidth > 0 && loadingStyle === "sweep";
  const pulseLoading = showLoadingPulse && innerWidth > 0 && !sweepLoading;

  return (
    <>
      <AreaGradientDefs
        edgeGradientId={edgeGradientId}
        edgeMaskId={edgeMaskId}
        fadeBottom={fadeBottom}
        fadeEdges={fadeEdges}
        fill={fill}
        fillOpacity={solidFillOpacity}
        gradientId={gradientId}
        gradientSpan={gradientSpan}
        gradientToOpacity={gradientToOpacity}
        innerHeight={innerHeight}
        innerWidth={innerWidth}
        isPatternFill={isPatternFill}
        resolvedStroke={resolvedStroke}
        strokeGradientId={strokeGradientId}
      />

      <SeriesHoverDim
        dimOpacity={0.6}
        enabled={showHighlight}
        seriesIndex={seriesIndex}
      >
        {useViewportEdgeFade ? (
          <g mask={`url(#${edgeMaskId})`}>{seriesLayers}</g>
        ) : (
          seriesLayers
        )}
      </SeriesHoverDim>

      {/* Highlight segment on hover — isolated hover subscriber. */}
      <SeriesHighlightLayer
        enabled={highlightEnabled}
        height={innerHeight}
        pathRef={pathRef}
        stroke={resolvedStroke}
        strokeWidth={strokeWidth}
      />

      {showMarkers && showSeriesContent ? (
        <SeriesMarkers
          animate={animate}
          dataKey={dataKey}
          {...markers}
          fill={markers?.fill ?? resolvedStroke}
          stroke={markers?.stroke ?? markers?.fill ?? resolvedStroke}
        />
      ) : null}

      {sweepLoading ? (
        <LineLoadingSweep
          curve={curve}
          key="loading-sweep"
          mode={pulseMode ?? "loop"}
          onTransitionComplete={handleLoadingPulseComplete}
          stroke={loadingStroke}
          strokeOpacity={loadingStrokeOpacity}
          strokeWidth={strokeWidth}
          withArea
        />
      ) : null}
      {pulseLoading && pathD ? (
        <LineLoadingPulseStroke
          key="loading-pulse"
          loopEpoch={pulseEpoch}
          mode={pulseMode ?? undefined}
          onCycleComplete={handleLoadingPulseComplete}
          pathD={pathD}
          stroke={loadingStroke}
          strokeOpacity={loadingStrokeOpacity}
          strokeWidth={strokeWidth}
        />
      ) : null}
    </>
  );
}

Area.displayName = "Area";

export default Area;
