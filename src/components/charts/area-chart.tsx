"use client";

import type { Transition } from "motion/react";
import { domAnimation, LazyMotion } from "motion/react";
import {
  Children,
  type CSSProperties,
  isValidElement,
  type ReactNode,
  useCallback,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "@/lib/utils";
import { Area, type AreaProps } from "./area";
import {
  type AreaStackOffset,
  areaStackKeys,
  stackAreaData,
} from "./area-stack";
import { AreaValueLabels } from "./area-value-labels";
import {
  isNonSeriesChartChild,
  type LineConfig,
  type Margin,
  useStableMargin,
} from "./chart-context";
import { ChartLoadingLabel } from "./chart-loading-label";
import { ParentSize } from "./chart-parent-size";
import {
  type ChartPhase,
  type ChartStatus,
  DEFAULT_CHART_STATUS,
  DEFAULT_Y_DOMAIN_TWEEN_MS,
  resolveRestingChartPhase,
} from "./chart-phase";
import { PatternArea } from "./pattern-area";
import {
  TimeSeriesChartInner,
  timeSeriesChartHasRoom,
} from "./time-series-chart-shell";
import { normalizeYAxisId } from "./y-axis-scales";

export interface AreaChartProps {
  /** Data array - each item should have a date field and numeric values */
  data: Record<string, unknown>[];
  /** Key in data for the x-axis (date). Default: "date" */
  xDataKey?: string;
  /** Chart margins */
  margin?: Partial<Margin>;
  /** Animation duration in milliseconds. Default: 1100 */
  animationDuration?: number;
  /** CSS easing for clip-reveal. Default: cubic-bezier(0.85, 0, 0.15, 1) */
  animationEasing?: string;
  /** Motion enter transition (spring or cubic-bezier tween). */
  enterTransition?: Transition;
  /** Signature of motion URL state — triggers reveal replay when it changes. */
  revealSignature?: string;
  /** Aspect ratio as "width / height". Default: "2 / 1" */
  aspectRatio?: string;
  /** Additional class name for the container */
  className?: string;
  /** Loading vs ready — drives chart phase and loading chrome. Default: `"ready"`. */
  status?: ChartStatus;
  /** Centered shimmer label while loading. */
  loadingLabel?: string;
  /** Animate y-domain over this duration (ms) on status transitions. Default: 500. */
  yDomainTweenDuration?: number;
  /** Animate y-domain when status or target domain changes. Default: true */
  yDomainTween?: boolean;
  /** Visible x-domain for brush zoom. */
  xDomain?: [Date, Date];
  /** Full dataset length for x-scale padding when `xDomain` is set. */
  xDomainSlotCount?: number;
  /** Tween y-domain when brush changes the visible x-range. Default: false */
  tweenYDomainOnXDomainChange?: boolean;
  /** Inline container styles (e.g. fixed height for brush strip). */
  style?: CSSProperties;
  /**
   * Stack the areas on top of each other, in child order (first = bottom).
   * Positive values stack up and negative values down. Tooltips and value
   * labels keep each series' own value. Default: false
   */
  stacked?: boolean;
  /**
   * `"expand"` normalises every row so the stack fills 0–1 (percent area
   * chart); format the axis with `YAxis formatValue`. Only applies with
   * `stacked`. Default: `"none"`
   */
  stackOffset?: AreaStackOffset;
  /** Fires when the internal chart phase changes (e.g. OG capture readiness). */
  onPhaseChange?: (phase: ChartPhase) => void;
  /** Child components (Area, Grid, ChartTooltip, etc.) */
  children: ReactNode;
}

const DEFAULT_MARGIN: Margin = { top: 40, right: 40, bottom: 40, left: 40 };

type AreaSeriesConfig = LineConfig & AreaProps;

/** Adds the hidden stack keys each area plots at (no-op when not stacked). */
function withStackKeys(
  areas: AreaSeriesConfig[],
  stacked: boolean
): AreaSeriesConfig[] {
  if (!stacked) {
    return areas;
  }
  return areas.map((area) => {
    const keys = areaStackKeys(area.dataKey);
    return { ...area, plotKey: keys.top, baseKey: keys.base };
  });
}

/** Percent stacks span exactly 0–1: no headroom above the full stack. */
const EXPAND_Y_DOMAIN = [0, 1] as [number, number];

function extractAreaConfigs(children: ReactNode): (LineConfig & AreaProps)[] {
  const configs: (LineConfig & AreaProps)[] = [];

  Children.forEach(children, (child) => {
    if (!isValidElement(child)) {
      return;
    }

    const childType = child.type as {
      displayName?: string;
      name?: string;
    };
    const componentName =
      typeof child.type === "function"
        ? childType.displayName || childType.name || ""
        : "";

    const props = child.props as AreaProps | undefined;
    const isPatternArea =
      componentName === "PatternArea" || child.type === PatternArea;
    // Overlays that carry a dataKey but are not series of their own.
    const isSeriesOverlay =
      componentName === "TrendLine" ||
      componentName === "LineSeriesTerminalMarker" ||
      componentName === "LineBackdrop" ||
      isNonSeriesChartChild(child);
    const isAreaComponent =
      componentName === "Area" ||
      child.type === Area ||
      (props &&
        typeof props.dataKey === "string" &&
        props.dataKey.length > 0 &&
        !isPatternArea &&
        !isSeriesOverlay);

    if (isAreaComponent && props?.dataKey) {
      configs.push({
        ...props,
        dataKey: props.dataKey,
        stroke: props.stroke || props.fill || "var(--chart-line-primary)",
        strokeWidth: props.strokeWidth || 2,
        yAxisId: props.yAxisId,
      });
    }
  });

  return configs;
}

export function AreaChart({
  data,
  xDataKey = "date",
  margin: marginProp,
  animationDuration = 1100,
  animationEasing,
  enterTransition,
  revealSignature,
  aspectRatio = "2 / 1",
  className = "",
  status = DEFAULT_CHART_STATUS,
  loadingLabel,
  yDomainTweenDuration = DEFAULT_Y_DOMAIN_TWEEN_MS,
  yDomainTween = true,
  xDomain,
  xDomainSlotCount,
  tweenYDomainOnXDomainChange = false,
  style,
  stacked = false,
  stackOffset = "none",
  onPhaseChange,
  children,
}: AreaChartProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const margin = useStableMargin({ ...DEFAULT_MARGIN, ...marginProp });
  const areas = useMemo(
    () => withStackKeys(extractAreaConfigs(children), stacked),
    [children, stacked]
  );
  // The shell only reads the series fields; key them by a string signature so
  // new `children` identities (every parent render) skip shell recomputation.
  const linesSignature = useMemo(
    () =>
      JSON.stringify(
        areas.map(
          ({ dataKey, stroke, strokeWidth, yAxisId, plotKey, baseKey }) => ({
            dataKey,
            stroke,
            strokeWidth,
            yAxisId,
            plotKey,
            baseKey,
          })
        )
      ),
    [areas]
  );
  const lines = useMemo(
    () => JSON.parse(linesSignature) as LineConfig[],
    [linesSignature]
  );
  const chartData = useMemo(
    () => (stacked ? stackAreaData(data, lines, stackOffset) : data),
    [data, lines, stackOffset, stacked]
  );
  const yDomainOverrides = useMemo(() => {
    if (!stacked || stackOffset !== "expand") {
      return undefined;
    }
    const overrides: Record<string, [number, number]> = {};
    for (const line of lines) {
      overrides[normalizeYAxisId(line.yAxisId)] = EXPAND_Y_DOMAIN;
    }
    return overrides;
  }, [lines, stackOffset, stacked]);
  const [chartPhase, setChartPhase] = useState<ChartPhase>(() =>
    resolveRestingChartPhase(status)
  );
  const handlePhaseChange = useCallback(
    (phase: ChartPhase) => {
      setChartPhase(phase);
      onPhaseChange?.(phase);
    },
    [onPhaseChange]
  );

  const showLoadingLabel = Boolean(
    loadingLabel?.trim() &&
      (chartPhase === "loading" ||
        chartPhase === "exiting" ||
        chartPhase === "gridTweenReady" ||
        chartPhase === "revealingLoading")
  );

  return (
    <LazyMotion features={domAnimation}>
      <div
        className={cn("relative w-full", className)}
        ref={containerRef}
        style={{ aspectRatio, touchAction: "none", ...style }}
      >
        <ParentSize debounceTime={10}>
          {({ width, height }) =>
            timeSeriesChartHasRoom(width, height) ? (
              <TimeSeriesChartInner
                animationDuration={animationDuration}
                animationEasing={animationEasing}
                chartStatus={status}
                clipPathId="chart-area-grow-clip"
                containerRef={containerRef}
                data={chartData}
                enterTransition={enterTransition}
                height={height}
                lines={lines}
                loadingLabel={loadingLabel}
                margin={margin}
                onPhaseChange={handlePhaseChange}
                revealSignature={revealSignature}
                tweenYDomainOnXDomainChange={tweenYDomainOnXDomainChange}
                width={width}
                xDataKey={xDataKey}
                xDomain={xDomain}
                xDomainSlotCount={xDomainSlotCount}
                yDomainOverrides={yDomainOverrides}
                yDomainTween={yDomainTween}
                yDomainTweenDuration={yDomainTweenDuration}
              >
                {children}
                {/* Resolve labels together, above all fills and outside their edge masks. */}
                <AreaValueLabels series={areas} />
              </TimeSeriesChartInner>
            ) : null
          }
        </ParentSize>
        {showLoadingLabel ? (
          <ChartLoadingLabel
            exiting={chartPhase !== "loading"}
            text={loadingLabel}
          />
        ) : null}
      </div>
    </LazyMotion>
  );
}

export { Area, type AreaProps } from "./area";

export default AreaChart;
