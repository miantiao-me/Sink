"use client";

import {
  type ScaleLinear,
  type ScaleTime,
  scaleBand,
  scaleLinear,
} from "d3-scale";
import type { Transition } from "motion/react";
import { domAnimation, LazyMotion } from "motion/react";
import {
  memo,
  type ReactElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import { DEFAULT_ANIMATION_EASING } from "./animation";
import type { BarProps } from "./bar";
import { topSquareCenterY } from "./bar-squares-layout";
import {
  forEachChartChild,
  isClipExcludedComponent,
  isPostOverlayComponent,
  isUnderlayComponent,
  isUnresolvedLazyChartChild,
  renderKeyedChartLayers,
  resolveChartChildElement,
} from "./chart-child-passthrough";
import {
  ChartProvider,
  isNonSeriesChartChild,
  type LineConfig,
  type Margin,
  type TooltipData,
  useStableMargin,
} from "./chart-context";
import { isGradientDefComponent, isPatternDefComponent } from "./chart-defs";
import { shortDateFmt } from "./chart-formatters";
import { ParentSize } from "./chart-parent-size";
import {
  type ChartPhase,
  type ChartStatus,
  DEFAULT_CHART_LIFECYCLE,
  DEFAULT_Y_DOMAIN_TWEEN_MS,
  resolveRestingChartPhase,
} from "./chart-phase";
import { BarLoadingSkeleton } from "./loading-sweep";
import { localPoint } from "./local-point";
import { useReferenceAreaConfigs } from "./reference-area-config";
import { useAnimatedYDomains } from "./use-animated-y-domains";
import { useScheduledTooltip } from "./use-scheduled-tooltip";
import {
  buildYScalesForLines,
  DEFAULT_Y_AXIS_ID,
  getPrimaryYScale,
  normalizeYAxisId,
  wrapSingleYScale,
} from "./y-axis-scales";
import {
  collectBarValueExtents,
  computeDivergingStackOffsets,
  resolveBarValueDomain,
  stackSegmentPosition,
  type YDomain,
} from "./y-domain-utils";

/** Skeleton bars to show when `status="loading"` and `data` is empty. */
const FALLBACK_LOADING_BARS = 12;

export type BarOrientation = "vertical" | "horizontal";

export interface BarChartProps {
  /** Data array - each item should have an x-axis key and numeric values */
  data: Record<string, unknown>[];
  /** Key in data for the categorical axis. Default: "name" */
  xDataKey?: string;
  /** Chart margins */
  margin?: Partial<Margin>;
  /** Animation duration in milliseconds. Default: 1100 */
  animationDuration?: number;
  /** CSS easing for bar grow transitions. */
  animationEasing?: string;
  /** Motion enter transition (spring or cubic-bezier tween). */
  enterTransition?: Transition;
  /** Signature of motion URL state — triggers enter replay when it changes. */
  revealSignature?: string;
  /** Aspect ratio as "width / height". Default: "2 / 1" */
  aspectRatio?: string;
  /** Additional class name for the container */
  className?: string;
  /** Gap between bar groups as a fraction of band width (0-1). Default: 0.2 */
  barGap?: number;
  /** Fixed bar width in pixels. If not set, bars auto-size to fill the band. */
  barWidth?: number;
  /** Bar chart orientation. Default: "vertical" */
  orientation?: BarOrientation;
  /** Whether to stack bars instead of grouping them. Default: false */
  stacked?: boolean;
  /** Gap between stacked bar segments in pixels. Default: 0 */
  stackGap?: number;
  /** When set, tooltip Y positions snap to the top square center (shape variant). */
  squareSnap?: { squareGap: number; groupGap?: number; fit?: boolean };
  /** Child components (Bar, Grid, ChartTooltip, etc.). Optional — omit for a
   * pure `status="loading"` skeleton. */
  children?: ReactNode;
  /** Reports reveal lifecycle for OG screenshots and loading orchestration. */
  onPhaseChange?: (phase: ChartPhase) => void;
  /** Fetch / display status. When `"loading"`, a shimmer skeleton replaces the
   * bars (no chart data required). Default: `"ready"`. */
  status?: ChartStatus;
  /** Fill color for the loading skeleton. Defaults to the first `<Bar>`'s
   * `stroke`, falling back to `var(--foreground)`. */
  loadingFill?: string;
  /**
   * When `data` changes after the reveal, tween the value axis and grid to
   * the new domain while bars morph to their new size. Default: true
   */
  yDomainTween?: boolean;
  /** Duration of the data-change tween in ms. Default: 500 */
  yDomainTweenDuration?: number;
}

const DEFAULT_MARGIN: Margin = { top: 40, right: 40, bottom: 40, left: 40 };

function isSeriesOverlayComponent(child: ReactElement): boolean {
  const childType = child.type as { displayName?: string; name?: string };
  const componentName =
    typeof child.type === "function"
      ? childType.displayName || childType.name || ""
      : "";
  return componentName === "TrendLine";
}

interface BarChartLayers {
  defs: ReactElement[];
  clipExcluded: ReactElement[];
  underlay: ReactElement[];
  preOverlay: ReactElement[];
  /** Trend lines draw above every bar regardless of child order. */
  seriesOverlay: ReactElement[];
  postOverlay: ReactElement[];
  hasPendingLazy: boolean;
}

/** Separate children into defs, pre-overlay, and post-overlay layers. */
function partitionBarChartLayers(children: ReactNode): BarChartLayers {
  const defs: ReactElement[] = [];
  const clipExcluded: ReactElement[] = [];
  const underlay: ReactElement[] = [];
  const preOverlay: ReactElement[] = [];
  const seriesOverlay: ReactElement[] = [];
  const postOverlay: ReactElement[] = [];
  let hasPendingLazy = false;

  forEachChartChild(children, (child) => {
    const resolvedChild = resolveChartChildElement(child);
    if (isUnresolvedLazyChartChild(resolvedChild)) {
      hasPendingLazy = true;
    }

    if (isGradientDefComponent(resolvedChild)) {
      defs.push(child);
    } else if (isPatternDefComponent(resolvedChild)) {
      preOverlay.push(child);
    } else if (isPostOverlayComponent(resolvedChild)) {
      postOverlay.push(child);
    } else if (isClipExcludedComponent(resolvedChild)) {
      clipExcluded.push(child);
    } else if (isUnderlayComponent(resolvedChild)) {
      underlay.push(child);
    } else if (isSeriesOverlayComponent(resolvedChild)) {
      seriesOverlay.push(child);
    } else {
      preOverlay.push(child);
    }
  });

  return {
    defs,
    clipExcluded: renderKeyedChartLayers(clipExcluded),
    underlay: renderKeyedChartLayers(underlay),
    preOverlay: renderKeyedChartLayers(preOverlay),
    seriesOverlay: renderKeyedChartLayers(seriesOverlay),
    postOverlay: renderKeyedChartLayers(postOverlay),
    hasPendingLazy,
  };
}

// Extract bar configs from children synchronously
function extractBarConfigs(children: ReactNode): LineConfig[] {
  const configs: LineConfig[] = [];

  forEachChartChild(children, (child) => {
    const childType = child.type as {
      displayName?: string;
      name?: string;
      __isBarDepthLayer?: boolean;
    };
    // Bar-depth surface layers (BarDepthBack/Front, BarPulse) carry a
    // `dataKey` to pair with a Bar but are not series themselves — skip them
    // so they don't inflate the series count and shrink the real bars.
    if (childType.__isBarDepthLayer) {
      return;
    }
    const componentName =
      typeof child.type === "function"
        ? childType.displayName || childType.name || ""
        : "";
    // Trend overlays fit an existing series — not a bar series themselves.
    if (componentName === "TrendLine" || isNonSeriesChartChild(child)) {
      return;
    }

    const props = child.props as BarProps | undefined;
    const isBarComponent =
      componentName === "Bar" ||
      componentName === "BarSquares" ||
      (props && typeof props.dataKey === "string" && props.dataKey.length > 0);

    if (isBarComponent && props?.dataKey) {
      // Use stroke for tooltip dot color if provided, otherwise fall back to fill
      // This allows gradient/pattern fills to have a solid dot color
      const dotColor =
        props.stroke || props.fill || "var(--chart-line-primary)";
      configs.push({
        dataKey: props.dataKey,
        stroke: dotColor,
        strokeWidth: 0,
        yAxisId: props.yAxisId,
        baseKey: props.baseKey,
      });
    }
  });

  return configs;
}

interface OverlayDomainConfig {
  keys: string[];
  /** The Bar the overlay belongs to; `undefined` means the first Bar. */
  barKey?: string;
}

interface BarDomainOverlay {
  __barDomainKeys?: (props: unknown) => string[];
  __barKey?: (props: unknown) => string | undefined;
}

/** Value keys from overlays like `BarWhisker` and `BarTick`, for the domain. */
function extractOverlayDomainKeys(children: ReactNode): OverlayDomainConfig[] {
  const configs: OverlayDomainConfig[] = [];
  forEachChartChild(children, (child) => {
    const childType = child.type as BarDomainOverlay;
    if (typeof childType.__barDomainKeys !== "function") {
      return;
    }
    configs.push({
      keys: childType.__barDomainKeys(child.props),
      barKey: childType.__barKey?.(child.props),
    });
  });
  return configs;
}

interface ChartInnerProps {
  width: number;
  height: number;
  data: Record<string, unknown>[];
  xDataKey: string;
  margin: Margin;
  animationDuration: number;
  animationEasing: string;
  enterTransition?: Transition;
  revealSignature?: string;
  barGap: number;
  barWidthProp?: number;
  orientation: BarOrientation;
  stacked: boolean;
  stackGap: number;
  squareSnap?: { squareGap: number; groupGap?: number; fit?: boolean };
  children: ReactNode;
  containerRef: React.RefObject<HTMLDivElement | null>;
  onPhaseChange?: (phase: ChartPhase) => void;
  status: ChartStatus;
  loadingFill?: string;
  yDomainTween: boolean;
  yDomainTweenDuration: number;
}

function ChartInner(props: ChartInnerProps) {
  const { width, height } = props;
  if (width < 10 || height < 10) {
    return null;
  }
  return <ChartCore {...props} />;
}

const ChartCore = memo(function ChartCore({
  width,
  height,
  data,
  xDataKey,
  margin,
  animationDuration,
  animationEasing,
  enterTransition,
  revealSignature = "",
  barGap,
  barWidthProp,
  orientation,
  stacked,
  stackGap,
  squareSnap,
  children,
  containerRef,
  onPhaseChange,
  status,
  loadingFill,
  yDomainTween,
  yDomainTweenDuration,
}: ChartInnerProps) {
  const { tooltipData, setTooltipData, scheduleTooltip, clearTooltip } =
    useScheduledTooltip<TooltipData>();
  // A zero-duration reveal is loaded from the first render, so static charts
  // don't re-render (cursor / interaction wiring) after their first paint.
  const [isLoaded, setIsLoaded] = useState(
    () => animationDuration <= 0 && status !== "loading"
  );
  const [revealEpoch, setRevealEpoch] = useState(1);
  const hoveredBarIndex = tooltipData?.index ?? null;

  const isHorizontal = orientation === "horizontal";

  // Bar and overlay configs, keyed by a string signature so new `children`
  // identities (every parent render) keep the same references and skip the
  // domain and scale work.
  const linesSignature = useMemo(
    () => JSON.stringify(extractBarConfigs(children)),
    [children]
  );
  const lines = useMemo(
    () => JSON.parse(linesSignature) as LineConfig[],
    [linesSignature]
  );
  const overlayDomainsSignature = useMemo(
    () => JSON.stringify(extractOverlayDomainKeys(children)),
    [children]
  );
  const overlayDomains = useMemo(
    () => JSON.parse(overlayDomainsSignature) as OverlayDomainConfig[],
    [overlayDomainsSignature]
  );
  const effectiveLoadingFill =
    loadingFill ?? lines[0]?.stroke ?? "var(--foreground)";

  const innerWidth = width - margin.left - margin.right;
  const innerHeight = height - margin.top - margin.bottom;

  // Category accessor function - returns string for categorical scale
  const categoryAccessor = useCallback(
    (d: Record<string, unknown>): string => {
      const value = d[xDataKey];
      if (value instanceof Date) {
        return shortDateFmt.format(value);
      }
      return String(value ?? "");
    },
    [xDataKey]
  );

  // For compatibility with ChartContext, provide a Date-based xAccessor
  const xAccessorDate = useCallback(
    (d: Record<string, unknown>): Date => {
      const value = d[xDataKey];
      if (value instanceof Date) {
        return value;
      }
      return new Date();
    },
    [xDataKey]
  );

  // Category scale (band) - for the categorical axis
  const categoryScale = useMemo(() => {
    const domain = data.map((d) => categoryAccessor(d));
    const range: [number, number] = isHorizontal
      ? [0, innerHeight]
      : [0, innerWidth];
    return scaleBand<string>().domain(domain).range(range).padding(barGap);
  }, [innerWidth, innerHeight, data, categoryAccessor, barGap, isHorizontal]);

  // Band width for bars - use prop if provided, otherwise use scale's bandwidth
  const bandWidth = barWidthProp ?? categoryScale.bandwidth();

  // Range bars (`baseKey`) widen the domain to their base values too, as do
  // overlays like `BarWhisker`. Stacked charts ignore both, so only their
  // totals count.
  const domainKeys = useCallback(
    (dataKeys: string[]) => {
      if (stacked) {
        return dataKeys;
      }
      const baseKeys = lines.flatMap((line) =>
        line.baseKey && dataKeys.includes(line.dataKey) ? [line.baseKey] : []
      );
      // Whiskers and ticks widen the domain of the Bar they sit on.
      const overlayKeys = overlayDomains.flatMap(({ keys, barKey }) =>
        dataKeys.includes(barKey ?? lines[0]?.dataKey ?? "") ? keys : []
      );
      return [...dataKeys, ...baseKeys, ...overlayKeys];
    },
    [lines, overlayDomains, stacked]
  );

  const valueExtents = useMemo(
    () =>
      collectBarValueExtents(
        data,
        domainKeys(lines.map((line) => line.dataKey)),
        stacked
      ),
    [data, domainKeys, lines, stacked]
  );

  // Value scale (linear) - for the value axis. Always includes zero so bars
  // grow from the zero line in either direction.
  const valueScale = useMemo(() => {
    const range = isHorizontal ? [0, innerWidth] : [innerHeight, 0];
    return scaleLinear()
      .domain(resolveBarValueDomain(valueExtents))
      .nice()
      .range(range);
  }, [innerWidth, innerHeight, valueExtents, isHorizontal]);

  const yScales = useMemo(() => {
    if (isHorizontal) {
      return wrapSingleYScale(valueScale);
    }
    return buildYScalesForLines({
      lines,
      data,
      innerHeight,
      resolveDomain: (dataKeys) =>
        resolveBarValueDomain(
          collectBarValueExtents(data, domainKeys(dataKeys), stacked)
        ),
    });
  }, [data, domainKeys, innerHeight, isHorizontal, lines, stacked, valueScale]);

  const primaryYScale = getPrimaryYScale(yScales, valueScale);

  // Compute stack offsets for stacked bars
  const stackOffsets = useMemo(
    () =>
      stacked
        ? computeDivergingStackOffsets(
            data,
            lines.map((line) => line.dataKey)
          )
        : undefined,
    [data, lines, stacked]
  );

  // Column width for tooltip indicator
  const columnWidth = useMemo(() => {
    if (data.length < 1) {
      return 0;
    }
    return isHorizontal ? innerHeight / data.length : innerWidth / data.length;
  }, [innerWidth, innerHeight, data.length, isHorizontal]);

  // Pre-compute labels for ticker animation
  const dateLabels = useMemo(
    () => data.map((d) => categoryAccessor(d)),
    [data, categoryAccessor]
  );

  // Create a fake time scale for compatibility with ChartContext
  const fakeTimeScale = useMemo(() => {
    const now = Date.now();
    const start = now - data.length * 24 * 60 * 60 * 1000;
    const scale = {
      ...categoryScale,
      domain: () => [new Date(start), new Date(now)],
      range: () => [0, innerWidth] as [number, number],
      invert: (x: number) => new Date(start + (x / innerWidth) * (now - start)),
      copy: () => scale,
    };
    return scale;
  }, [categoryScale, innerWidth, data.length]);

  // Animation timing — replay when motion settings / status change. The
  // reset is adjusted during render ("store previous props in state") instead
  // of setState in an effect, so a replay costs a single render.
  const [revealKey, setRevealKey] = useState({
    animationDuration,
    revealSignature,
    status,
  });
  if (
    revealKey.animationDuration !== animationDuration ||
    revealKey.revealSignature !== revealSignature ||
    revealKey.status !== status
  ) {
    setRevealKey({ animationDuration, revealSignature, status });
    setRevealEpoch((n) => n + 1);
    setIsLoaded(animationDuration <= 0 && status !== "loading");
  }

  // biome-ignore lint/correctness/useExhaustiveDependencies: revealSignature
  useEffect(() => {
    // While loading, hold the skeleton (no reveal, no interaction). When
    // status flips to "ready" this effect re-runs and plays the grow reveal.
    if (status === "loading") {
      return;
    }
    const staggerMs = data.length > 1 ? animationDuration * 0.4 : 0;
    const timer = setTimeout(() => {
      setIsLoaded(true);
    }, animationDuration + staggerMs);
    return () => clearTimeout(timer);
  }, [animationDuration, revealSignature, status]);

  useEffect(() => {
    onPhaseChange?.(isLoaded ? "ready" : "revealing");
  }, [isLoaded, onPhaseChange]);

  // Data changes after the reveal tween the value domain (grid, axis
  // labels, tooltip) like the time-series charts; bars lay out on the
  // settled scale (`yDomainTargetByAxis`) and morph there with Motion.
  const targetDomainsByAxis = useMemo(() => {
    const domains: Record<string, YDomain> = {};
    for (const [axisId, scale] of Object.entries(yScales)) {
      domains[axisId] = scale.domain() as YDomain;
    }
    return domains;
  }, [yScales]);
  let domainPhase: ChartPhase = "revealing";
  if (status === "loading") {
    domainPhase = "loading";
  } else if (isLoaded) {
    domainPhase = "ready";
  }
  const animatedDomainsByAxis = useAnimatedYDomains({
    chartPhase: domainPhase,
    durationMs: yDomainTweenDuration,
    enabled: yDomainTween,
    skeletonByAxis: targetDomainsByAxis,
    targetByAxis: targetDomainsByAxis,
    tweenOnTargetChange: yDomainTween,
  });
  const liveYScales = useMemo(() => {
    if (animatedDomainsByAxis === targetDomainsByAxis) {
      return yScales;
    }
    const scales: Record<string, ScaleLinear<number, number>> = {};
    for (const [axisId, scale] of Object.entries(yScales)) {
      const domain = animatedDomainsByAxis[axisId];
      scales[axisId] = domain ? scale.copy().domain(domain) : scale;
    }
    return scales;
  }, [animatedDomainsByAxis, targetDomainsByAxis, yScales]);
  const liveValueScale = isHorizontal
    ? (liveYScales[DEFAULT_Y_AXIS_ID] ?? valueScale)
    : getPrimaryYScale(liveYScales, valueScale);

  // Mouse move handler
  const handleMouseMove = useCallback(
    (event: React.MouseEvent<SVGGElement>) => {
      const point = localPoint(event);
      if (!point) {
        return;
      }

      const pos = isHorizontal ? point.y - margin.top : point.x - margin.left;

      // Find which band the mouse is over
      const bandIndex = Math.floor(pos / columnWidth);
      const clampedIndex = Math.max(0, Math.min(data.length - 1, bandIndex));
      const d = data[clampedIndex];

      if (!d) {
        return;
      }

      // Calculate positions for each bar
      const yPositions: Record<string, number> = {};
      const xPositions: Record<string, number> = {};
      const barPos = categoryScale(categoryAccessor(d)) ?? 0;

      if (isHorizontal) {
        // Horizontal bars: dots at end of bar (x = value), centered vertically in band
        const seriesCount = lines.length;
        const groupGap = seriesCount > 1 ? 4 : 0;
        const individualBarHeight =
          seriesCount > 0
            ? (bandWidth - groupGap * (seriesCount - 1)) / seriesCount
            : bandWidth;

        if (stacked) {
          // Stacked horizontal: all bars same y, x at cumulative end
          for (const line of lines) {
            const value = d[line.dataKey];
            if (typeof value === "number") {
              const offset =
                stackOffsets?.get(clampedIndex)?.get(line.dataKey) ?? 0;
              const axisScale =
                yScales[normalizeYAxisId(line.yAxisId)] ?? valueScale;
              xPositions[line.dataKey] = axisScale(offset + value) ?? 0;
              yPositions[line.dataKey] = barPos + bandWidth / 2;
            }
          }
        } else {
          // Grouped horizontal: each bar at its own y position
          lines.forEach((line, idx) => {
            const value = d[line.dataKey];
            if (typeof value === "number") {
              const axisScale =
                yScales[normalizeYAxisId(line.yAxisId)] ?? valueScale;
              xPositions[line.dataKey] = axisScale(value) ?? 0;
              yPositions[line.dataKey] =
                barPos +
                idx * (individualBarHeight + groupGap) +
                individualBarHeight / 2;
            }
          });
        }
      } else if (stacked) {
        // Vertical stacked bars
        const lineKeys = lines.map((line) => line.dataKey);
        for (const line of lines) {
          const value = d[line.dataKey];
          if (typeof value === "number") {
            const offset =
              stackOffsets?.get(clampedIndex)?.get(line.dataKey) ?? 0;
            const axisScale =
              yScales[normalizeYAxisId(line.yAxisId)] ?? primaryYScale;
            // Outer end of the segment, shifted by the same per-side stack
            // gap as `<Bar>` (up for positive, down for negative).
            const { index } = stackSegmentPosition(d, lineKeys, line.dataKey);
            const gapShift = index * stackGap;
            const endY = axisScale(offset + value) ?? 0;
            yPositions[line.dataKey] =
              value >= 0 ? endY - gapShift : endY + gapShift;
          }
        }
      } else {
        // Vertical grouped bars
        const seriesCount = lines.length;
        const groupGap = seriesCount > 1 ? 4 : 0;
        const individualBarWidth =
          seriesCount > 0
            ? (bandWidth - groupGap * (seriesCount - 1)) / seriesCount
            : bandWidth;

        lines.forEach((line, idx) => {
          const value = d[line.dataKey];
          if (typeof value === "number") {
            const axisScale =
              yScales[normalizeYAxisId(line.yAxisId)] ?? primaryYScale;
            const baselineY = axisScale(0) ?? innerHeight;
            const valueY = axisScale(value) ?? 0;
            const barLengthPx = baselineY - valueY;

            if (squareSnap && !isHorizontal && value > 0) {
              yPositions[line.dataKey] = topSquareCenterY({
                baselineY,
                barLengthPx,
                squareSize: individualBarWidth,
                gap: squareSnap.squareGap,
                fit: squareSnap.fit,
              });
            } else {
              yPositions[line.dataKey] = valueY;
            }

            xPositions[line.dataKey] =
              barPos +
              idx * (individualBarWidth + groupGap) +
              individualBarWidth / 2;
          }
        });
      }

      // Tooltip position: for horizontal, position at max bar end; for vertical, center of band
      let tooltipX: number;
      if (isHorizontal) {
        // Position tooltip at the right-most bar edge — the value end for
        // positive bars, the zero line for negative ones.
        const maxX = Math.max(...Object.values(xPositions), valueScale(0) ?? 0);
        tooltipX = maxX;
      } else {
        tooltipX = barPos + bandWidth / 2;
      }

      scheduleTooltip({
        point: d,
        index: clampedIndex,
        x: tooltipX,
        yPositions,
        xPositions: Object.keys(xPositions).length > 0 ? xPositions : undefined,
      });
    },
    [
      categoryScale,
      valueScale,
      data,
      lines,
      margin.left,
      margin.top,
      categoryAccessor,
      columnWidth,
      bandWidth,
      isHorizontal,
      stacked,
      stackGap,
      scheduleTooltip,
      yScales,
      primaryYScale,
      squareSnap,
      innerHeight,
      stackOffsets,
    ]
  );

  const handleMouseLeave = useCallback(() => {
    clearTooltip();
  }, [clearTooltip]);

  const canInteract = isLoaded;

  const memoLayers = useMemo(
    () => partitionBarChartLayers(children),
    [children]
  );
  const layers = memoLayers.hasPendingLazy
    ? partitionBarChartLayers(children)
    : memoLayers;

  const referenceAreas = useReferenceAreaConfigs(children);

  const contextValue = {
    ...DEFAULT_CHART_LIFECYCLE,
    chartPhase: resolveRestingChartPhase(status),
    chartStatus: status,
    data,
    renderData: data,
    xScale: fakeTimeScale as unknown as ScaleTime<number, number>,
    yScale: liveValueScale,
    yScales: liveYScales,
    yDomainTweenDuration,
    yDomainTargetByAxis: targetDomainsByAxis,
    width,
    height,
    innerWidth,
    innerHeight,
    margin,
    columnWidth,
    tooltipData,
    setTooltipData,
    containerRef,
    lines,
    referenceAreas,
    isLoaded,
    animationDuration,
    animationEasing,
    enterTransition,
    revealEpoch,
    xAccessor: xAccessorDate,
    dateLabels,
    // Bar-specific properties
    barScale: categoryScale,
    bandWidth,
    hoveredBarIndex,
    barXAccessor: categoryAccessor,
    orientation,
    stacked,
    stackOffsets,
    squareSnap,
  };

  return (
    <ChartProvider value={contextValue}>
      <svg
        aria-hidden="true"
        className="overflow-visible"
        height={height}
        width={width}
      >
        {/* Gradient and pattern definitions */}
        {layers.defs.length > 0 && <defs>{layers.defs}</defs>}

        <rect fill="transparent" height={height} width={width} x={0} y={0} />

        {/* biome-ignore lint/a11y/noStaticElementInteractions: Chart interaction area */}
        <g
          onMouseLeave={canInteract ? handleMouseLeave : undefined}
          onMouseMove={canInteract ? handleMouseMove : undefined}
          style={{ cursor: canInteract ? "crosshair" : "default" }}
          transform={`translate(${margin.left},${margin.top})`}
        >
          {/* Background rect for mouse event detection */}
          <rect
            fill="transparent"
            height={innerHeight}
            width={innerWidth}
            x={0}
            y={0}
          />

          {layers.clipExcluded}
          {layers.underlay}
          {status === "loading" ? (
            <BarLoadingSkeleton
              barCount={data.length || FALLBACK_LOADING_BARS}
              fill={effectiveLoadingFill}
              innerHeight={innerHeight}
              innerWidth={innerWidth}
            />
          ) : (
            <>
              {layers.preOverlay}
              {layers.seriesOverlay}
            </>
          )}

          {/* Markers rendered last so they're on top for interaction */}
          {layers.postOverlay}
        </g>
      </svg>
    </ChartProvider>
  );
});

export function BarChart({
  data,
  xDataKey = "name",
  margin: marginProp,
  animationDuration = 1100,
  animationEasing = DEFAULT_ANIMATION_EASING,
  enterTransition,
  revealSignature,
  aspectRatio = "2 / 1",
  className = "",
  barGap = 0.2,
  barWidth,
  orientation = "vertical",
  stacked = false,
  stackGap = 0,
  squareSnap,
  children,
  onPhaseChange,
  status = "ready",
  loadingFill,
  yDomainTween = true,
  yDomainTweenDuration = DEFAULT_Y_DOMAIN_TWEEN_MS,
}: BarChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const margin = useStableMargin({ ...DEFAULT_MARGIN, ...marginProp });

  return (
    <LazyMotion features={domAnimation}>
      <div
        className={cn("relative w-full overflow-visible", className)}
        ref={containerRef}
        style={{ aspectRatio }}
      >
        <ParentSize debounceTime={10}>
          {({ width, height }) => (
            <ChartInner
              animationDuration={animationDuration}
              animationEasing={animationEasing}
              barGap={barGap}
              barWidthProp={barWidth}
              containerRef={containerRef}
              data={data}
              enterTransition={enterTransition}
              height={height}
              loadingFill={loadingFill}
              margin={margin}
              onPhaseChange={onPhaseChange}
              orientation={orientation}
              revealSignature={revealSignature}
              squareSnap={squareSnap}
              stacked={stacked}
              stackGap={stackGap}
              status={status}
              width={width}
              xDataKey={xDataKey}
              yDomainTween={yDomainTween}
              yDomainTweenDuration={yDomainTweenDuration}
            >
              {children}
            </ChartInner>
          )}
        </ParentSize>
      </div>
    </LazyMotion>
  );
}

BarChart.displayName = "BarChart";

export default BarChart;
