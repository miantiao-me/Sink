import {
  Circle,
  DashPathEffect,
  Group,
  LinearGradient,
  Mask,
  Path,
  Rect,
  RoundedRect,
  Skia,
  Line as SkiaLine,
  Text,
  vec,
} from "@shopify/react-native-skia";
import { useEffect, useMemo } from "react";
import {
  Easing,
  useDerivedValue,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import { type LiveLinePoint, useLiveChart } from "./live-line-chart";
import { liveX, liveY, monotoneTo } from "./live-math";
import { withAlpha } from "./theme";

export type Momentum = "up" | "down" | "flat";

export interface MomentumColors {
  up: string;
  down: string;
  flat: string;
}

/** Web `detectMomentum`: direction of the last 5 points vs the recent range. */
export function detectMomentum(data: LiveLinePoint[], lookback = 20): Momentum {
  if (data.length < 5) {
    return "flat";
  }
  const start = Math.max(0, data.length - lookback);
  let lo = Number.POSITIVE_INFINITY;
  let hi = Number.NEGATIVE_INFINITY;
  for (let i = start; i < data.length; i++) {
    const v = data[i]?.value ?? 0;
    lo = Math.min(lo, v);
    hi = Math.max(hi, v);
  }
  const range = hi - lo;
  if (range === 0) {
    return "flat";
  }
  const first = data[Math.max(start, data.length - 5)]?.value ?? 0;
  const delta = (data.at(-1)?.value ?? 0) - first;
  if (delta > range * 0.12) {
    return "up";
  }
  if (delta < -range * 0.12) {
    return "down";
  }
  return "flat";
}

export interface LiveLineProps {
  /** Line colour. Default: theme primary. */
  stroke?: string;
  /** Default: 2. */
  strokeWidth?: number;
  /** Gradient fill under the line. Default: true. */
  fill?: boolean;
  /** Pulsing ring around the live dot. Default: true. */
  pulse?: boolean;
  /** Live dot radius. Default: 4. */
  dotSize?: number;
  /** Value pill next to the live dot. Default: true. */
  badge?: boolean;
  /** Badge text (runs on the JS thread). Default: 2 decimals. */
  formatValue?: (value: number) => string;
  /** Colour the line and dot by recent direction. */
  momentumColors?: MomentumColors;
  /** Dashed line across the plot at the live value. Default: true. */
  showValueLine?: boolean;
}

const BADGE_H = 22;
const BADGE_PAD = 8;
const BADGE_GAP = 12;
/** Left edge fade (web 4%). */
const EDGE_FADE = 0.04;
const PULSE_MS = 1500;

const defaultFormat = (v: number) => v.toFixed(2);

/**
 * The live series: monotone line with a gradient fill, faded at the left
 * edge and past "now", a pulsing dot on the eased value and a value pill.
 * Paths rebuild on the UI thread every frame.
 */
export function LiveLine({
  stroke,
  strokeWidth = 2,
  fill = true,
  pulse = true,
  dotSize = 4,
  badge = true,
  formatValue = defaultFormat,
  momentumColors,
  showValueLine = true,
}: LiveLineProps) {
  const {
    plot,
    theme,
    fonts,
    data,
    value,
    windowMs,
    leadingMs,
    tickMs,
    times,
    values,
    nowMs,
    yMin,
    yMax,
    displayValue,
    scrubOpacity,
    reducedMotion,
  } = useLiveChart();

  const momentum = useMemo(() => detectMomentum(data), [data]);
  const base = stroke ?? theme.linePrimary;
  const lineColor = momentumColors ? momentumColors[momentum] : base;
  const dotColors = momentumColors ?? {
    up: theme.linePrimary,
    down: theme.chart5,
    flat: base,
  };
  const dotColor = dotColors[momentum];

  // Line through the visible points, the eased live tip and a queued point
  // one tick ahead (the line fades into it, as on web).
  const linePath = useDerivedValue(() => {
    const end = nowMs.value + leadingMs;
    const start = end - windowMs;
    const lo = yMin.value;
    const hi = yMax.value;
    const ts = times.value;
    const vs = values.value;
    const live = displayValue.value;
    const now = nowMs.value;
    const xs: number[] = [];
    const ys: number[] = [];
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i] ?? 0;
      // Keep one point before the window so the line enters from the edge.
      if (t < start && (ts[i + 1] ?? Number.POSITIVE_INFINITY) < start) {
        continue;
      }
      if (t >= now) {
        break;
      }
      xs.push(liveX(t, end, windowMs, plot));
      ys.push(liveY(vs[i] ?? 0, lo, hi, plot));
    }
    const tipY = liveY(live, lo, hi, plot);
    xs.push(liveX(now, end, windowMs, plot));
    ys.push(tipY);
    xs.push(liveX(now + tickMs, end, windowMs, plot));
    ys.push(tipY);
    const b = Skia.PathBuilder.Make();
    monotoneTo(b, xs, ys);
    return b.build();
  });

  const areaPath = useDerivedValue(() => {
    const p = Skia.PathBuilder.MakeFromPath(linePath.value);
    const last = p.getLastPt();
    const bounds = linePath.value.getBounds();
    p.lineTo(last.x, plot.bottom);
    p.lineTo(bounds.x, plot.bottom);
    p.close();
    return p.build();
  });

  const dotX = useDerivedValue(() =>
    liveX(nowMs.value, nowMs.value + leadingMs, windowMs, plot)
  );
  const dotY = useDerivedValue(() =>
    liveY(displayValue.value, yMin.value, yMax.value, plot)
  );

  // Fade in from the left edge; fade out between "now" and the edge.
  const plotW = plot.right - plot.left;
  const maskPositions = useDerivedValue(() => {
    const now = liveX(nowMs.value, nowMs.value + leadingMs, windowMs, plot);
    const f = Math.min(
      0.998,
      Math.max(EDGE_FADE + 0.001, (now - plot.left) / plotW)
    );
    return [0, EDGE_FADE, f, 1];
  });

  // Pulse: ring grows ×3.5 and fades over 1.5s, forever.
  const pulseT = useSharedValue(0);
  useEffect(() => {
    if (!pulse || reducedMotion) {
      return;
    }
    pulseT.value = withRepeat(
      withTiming(1, { duration: PULSE_MS, easing: Easing.linear }),
      -1,
      false
    );
  }, [pulse, reducedMotion, pulseT]);
  const pulseR = useDerivedValue(() => dotSize * (1 + 2.5 * pulseT.value));
  const pulseOpacity = useDerivedValue(() => 0.5 * (1 - pulseT.value));

  // Dot + badge dim while scrubbing (web: 0.25).
  const liveOpacity = useDerivedValue(() => 1 - 0.75 * scrubOpacity.value);

  const label = formatValue(value);
  const badgeW = Math.ceil(fonts.badge.getTextWidth(label)) + BADGE_PAD * 2;
  // Right of the dot; flips left when it would leave the canvas.
  const badgeX = useDerivedValue(() => {
    const right = dotX.value + BADGE_GAP;
    return right + badgeW > plot.right + 12
      ? dotX.value - BADGE_GAP - badgeW
      : right;
  });
  const badgeY = useDerivedValue(() => dotY.value - BADGE_H / 2);
  const badgeTextX = useDerivedValue(() => badgeX.value + BADGE_PAD);
  const badgeTextY = useDerivedValue(() => dotY.value + 4);
  const valueP1 = useDerivedValue(() => vec(plot.left, dotY.value));
  const valueP2 = useDerivedValue(() => vec(plot.right, dotY.value));

  const clip = useMemo(
    () =>
      Skia.XYWHRect(
        plot.left,
        plot.top - 20,
        plotW,
        plot.bottom - plot.top + 40
      ),
    [plot, plotW]
  );

  return (
    <>
      <Group clip={clip}>
        <Mask
          mask={
            <Rect
              height={plot.bottom - plot.top + 40}
              width={plotW}
              x={plot.left}
              y={plot.top - 20}
            >
              <LinearGradient
                colors={["#0000", "#000", "#000", "#0000"]}
                end={vec(plot.right, 0)}
                positions={maskPositions}
                start={vec(plot.left, 0)}
              />
            </Rect>
          }
        >
          {fill ? (
            <Path path={areaPath}>
              <LinearGradient
                colors={[withAlpha(lineColor, 0.1), withAlpha(lineColor, 0)]}
                end={vec(0, plot.bottom)}
                start={vec(0, plot.top)}
              />
            </Path>
          ) : null}
          <Path
            path={linePath}
            strokeCap="round"
            strokeJoin="round"
            strokeWidth={strokeWidth}
            style="stroke"
          >
            <LinearGradient
              colors={[lineColor, withAlpha(lineColor, 0.6)]}
              end={vec(0, plot.bottom)}
              start={vec(0, plot.top)}
            />
          </Path>
        </Mask>
      </Group>
      {showValueLine ? (
        <SkiaLine
          color={lineColor}
          opacity={0.25}
          p1={valueP1}
          p2={valueP2}
          strokeWidth={1}
        >
          <DashPathEffect intervals={[4, 4]} />
        </SkiaLine>
      ) : null}
      <Group opacity={liveOpacity}>
        {pulse && !reducedMotion ? (
          <Circle
            color={dotColor}
            cx={dotX}
            cy={dotY}
            opacity={pulseOpacity}
            r={pulseR}
            strokeWidth={1.5}
            style="stroke"
          />
        ) : null}
        <Circle
          color={dotColor}
          cx={dotX}
          cy={dotY}
          opacity={0.1}
          r={dotSize + 2}
        />
        <Circle color={theme.dotRing} cx={dotX} cy={dotY} r={dotSize + 1} />
        <Circle color={dotColor} cx={dotX} cy={dotY} r={dotSize} />
        {badge ? (
          <>
            <RoundedRect
              color={theme.tooltipBackground}
              height={BADGE_H}
              opacity={0.95}
              r={6}
              width={badgeW}
              x={badgeX}
              y={badgeY}
            />
            <Text
              color={theme.tooltipForeground}
              font={fonts.badge}
              text={label}
              x={badgeTextX}
              y={badgeTextY}
            />
          </>
        ) : null}
      </Group>
    </>
  );
}
