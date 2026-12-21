import {
  Group,
  Line,
  matchFont,
  type SkFont,
  Text,
} from "@shopify/react-native-skia";
import { useEffect, useMemo } from "react";
import { Platform } from "react-native";
import {
  type SharedValue,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useRing } from "./ring-context";
import {
  isFullArc,
  outsideArcLabelPoint,
  polarToCartesian,
} from "./ring-geometry";

export interface RingGridProps {
  /** Ticks as fractions of `maxValue` (0–1), or a number of intervals. Default: 4. */
  ticks?: number | number[];
  /** Default: whole percent ("25%"). */
  tickFormat?: (fraction: number) => string;
  /** Spokes across the rings at every tick. Default: true. */
  showSpokes?: boolean;
  /** Tick labels outside the outer ring. Default: true. */
  showLabels?: boolean;
  /** Spoke colour. Default: theme foreground. */
  stroke?: string;
  /** Default: 0.2. */
  strokeOpacity?: number;
  /** Spoke overhang past the outer ring, px. Default: 4. */
  tickLength?: number;
  /** Default: theme label. */
  labelColor?: string;
  /** Default: scales with the chart (9–12). */
  fontSize?: number;
  /** Gap between spoke end and label, px. Default: 4. */
  labelOffset?: number;
}

/** `RingChart` padding when a `RingGrid` is present (label room). */
export const RING_GRID_PADDING = 32;

/** Web `animation.ts` grid timings. */
const SPOKE_SPRING = { stiffness: 80, damping: 15, mass: 1 };
const SPOKE_STAGGER_MS = 50;
const RING_STAGGER_MS = 80;
const LABEL_STAGGER_MS = 80;
const LABEL_FADE_MS = 500;

const fontFamily = Platform.select({
  ios: "Menlo",
  default: "monospace",
});

const defaultTickFormat = (fraction: number) =>
  `${Math.round(fraction * 100)}%`;

function resolveTicks(ticks: number | number[], fullCircle: boolean) {
  const n = typeof ticks === "number" ? Math.max(1, Math.round(ticks)) : 0;
  const list =
    typeof ticks === "number"
      ? Array.from({ length: n + 1 }, (_, i) => i / n)
      : ticks;
  const clamped = list.filter((t) => t >= 0 && t <= 1);
  // 0% and 100% coincide on a full circle.
  return fullCircle && clamped.includes(0)
    ? clamped.filter((t) => t < 1)
    : clamped;
}

/**
 * Spokes across the rings at progress intervals, with tick labels around
 * the outside. Place before the `Ring`s. Spokes extend outward one after
 * another, then the labels slide out from the centre.
 */
export function RingGrid({
  ticks = 4,
  tickFormat = defaultTickFormat,
  showSpokes = true,
  showLabels = true,
  stroke,
  strokeOpacity = 0.2,
  tickLength = 4,
  labelColor,
  fontSize: fontSizeProp,
  labelOffset = 4,
}: RingGridProps) {
  const {
    data,
    size,
    startAngle,
    endAngle,
    getRingRadii,
    theme,
    reducedMotion,
  } = useRing();
  const fontSize = fontSizeProp ?? Math.min(12, Math.max(9, size / 26));
  const font = useMemo(
    () => matchFont({ fontFamily, fontSize, fontWeight: "400" }),
    [fontSize]
  );
  const count = data.length;

  const geometry = useMemo(() => {
    if (count === 0) {
      return [];
    }
    const inner = getRingRadii(0).innerRadius;
    const outer = getRingRadii(count - 1).outerRadius + tickLength;
    const span = endAngle - startAngle;
    return resolveTicks(ticks, isFullArc(startAngle, endAngle)).map(
      (fraction) => {
        const angle = startAngle + span * fraction;
        const text = tickFormat(fraction);
        const width = font.getTextWidth(text);
        return {
          key: fraction,
          text,
          width,
          a: polarToCartesian(angle, inner),
          b: polarToCartesian(angle, outer),
          label: outsideArcLabelPoint(
            angle,
            outer,
            labelOffset,
            width,
            fontSize
          ),
        };
      }
    );
  }, [
    count,
    getRingRadii,
    tickLength,
    startAngle,
    endAngle,
    ticks,
    tickFormat,
    labelOffset,
    font,
    fontSize,
  ]);

  const color = stroke ?? theme.foreground;
  const labelDelay = count * RING_STAGGER_MS * 0.5;

  return (
    <Group>
      {showSpokes
        ? geometry.map((t, i) => (
            <Spoke
              a={t.a}
              b={t.b}
              color={color}
              delay={i * SPOKE_STAGGER_MS}
              instant={reducedMotion}
              key={t.key}
              opacity={strokeOpacity}
            />
          ))
        : null}
      {showLabels
        ? geometry.map((t, i) => (
            <TickLabel
              color={labelColor ?? theme.label}
              delay={labelDelay + i * LABEL_STAGGER_MS}
              font={font}
              fontSize={fontSize}
              instant={reducedMotion}
              key={t.key}
              text={t.text}
              width={t.width}
              x={t.label.x}
              y={t.label.y}
            />
          ))
        : null}
    </Group>
  );
}

function useEnter(delay: number, instant: boolean, spring: boolean) {
  const p = useSharedValue(instant ? 1 : 0);
  // Mount only: replays remount the chart.
  useEffect(() => {
    if (instant) {
      return;
    }
    p.value = withDelay(
      delay,
      spring
        ? withSpring(1, SPOKE_SPRING)
        : withTiming(1, { duration: LABEL_FADE_MS })
    );
  }, [delay, instant, spring, p]);
  return p;
}

function Spoke({
  a,
  b,
  color,
  opacity,
  delay,
  instant,
}: {
  a: { x: number; y: number };
  b: { x: number; y: number };
  color: string;
  opacity: number;
  delay: number;
  instant: boolean;
}) {
  const p = useEnter(delay, instant, true);
  const p2 = useDerivedValue(() => ({
    x: a.x + (b.x - a.x) * p.value,
    y: a.y + (b.y - a.y) * p.value,
  }));
  return (
    <Line
      color={color}
      opacity={opacity}
      p1={a}
      p2={p2}
      strokeCap="round"
      strokeWidth={1}
    />
  );
}

function TickLabel({
  text,
  width,
  x,
  y,
  font,
  fontSize,
  color,
  delay,
  instant,
}: {
  text: string;
  width: number;
  x: number;
  y: number;
  font: SkFont;
  fontSize: number;
  color: string;
  delay: number;
  instant: boolean;
}) {
  // Fades in while sliding out from the centre (web: spring on x / y).
  const fade = useEnter(delay, instant, false);
  const slide = useEnter(delay, instant, true);
  const transform = useSlide(slide, x, y);
  return (
    <Group opacity={fade} transform={transform}>
      <Text
        color={color}
        font={font}
        text={text}
        x={x - width / 2}
        y={y + fontSize * 0.35}
      />
    </Group>
  );
}

function useSlide(p: SharedValue<number>, x: number, y: number) {
  return useDerivedValue(() => [
    { translateX: -x * (1 - p.value) },
    { translateY: -y * (1 - p.value) },
  ]);
}
