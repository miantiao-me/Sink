import {
  Group,
  RoundedRect,
  type SkFont,
  Text,
} from "@shopify/react-native-skia";
import { useEffect, useRef } from "react";
import {
  type SharedValue,
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import {
  type BarRect,
  collectValues,
  useChart,
  withChartPlugin,
} from "./chart-context";
import { CHART_EASING, DATA_TWEEN_MS, EASE_IN_OUT } from "./motion";

export type BarLineCap = "round" | "butt" | number;
export type BarAnimationType = "grow" | "fade";

export interface BarProps {
  dataKey: string;
  /** Tooltip label. Default: `dataKey`. */
  label?: string;
  /** Bar colour. Default: theme primary / secondary by series order. */
  fill?: string;
  /** Tooltip dot colour. Default: `fill`. */
  stroke?: string;
  /** Corner style: "round" (min(width / 2, 8)), "butt", or a radius. Default: "round". */
  lineCap?: BarLineCap;
  /** Play the enter animation. Default: true. */
  animate?: boolean;
  /** "grow" from the zero line, or "fade" in. Default: "grow". */
  animationType?: BarAnimationType;
  /** Opacity of the other bars while scrubbing. Default: 0.3. */
  fadedOpacity?: number;
  /** Delay between bars in ms. Default: 40% of the duration spread over the bars. */
  staggerDelay?: number;
  /** Floor short bars to this height in px (grouped bars only). Default: 0. */
  minBarHeight?: number;
  /** Show the value inside each bar when it fits. Default: false. */
  showValue?: boolean;
  valueLabelFormatter?: (value: number) => string;
  /** Default: white. */
  valueLabelColor?: string;
  /** Morph duration in ms when `data` changes. Default: 500. */
  morphDuration?: number;
}

/** Web `bar.tsx`: dim siblings with `opacity 0.15s ease-in-out`. */
const DIM_MS = 150;
const LABEL_PAD = 4;
const LABEL_H = 14;

const defaultValueFormat = (value: number) =>
  Math.round(value).toLocaleString("en-US");

function BarImpl({
  dataKey,
  fill,
  lineCap = "round",
  animate = true,
  animationType = "grow",
  fadedOpacity = 0.3,
  staggerDelay,
  minBarHeight = 0,
  showValue = false,
  valueLabelFormatter = defaultValueFormat,
  valueLabelColor = "#ffffff",
  morphDuration = DATA_TWEEN_MS,
}: BarProps) {
  const {
    bars,
    series,
    theme,
    fonts,
    animationDuration,
    reducedMotion,
    activeIndex,
    tooltipOpacity,
  } = useChart();
  const rects = bars?.rects[dataKey];
  if (!(bars && rects)) {
    return null;
  }

  const color =
    fill ??
    series.find((s) => s.dataKey === dataKey)?.stroke ??
    theme.linePrimary;
  const stagger =
    staggerDelay ??
    (rects.length > 1 ? (animationDuration * 0.4) / rects.length : 0);
  const animated = animate && !reducedMotion;

  return (
    <Group>
      {rects.map((rect, i) => (
        <AnimatedBar
          activeIndex={activeIndex}
          animated={animated}
          animationType={animationType}
          baseline={bars.baseline}
          color={color}
          delay={i * stagger}
          duration={animationDuration}
          fadedOpacity={fadedOpacity}
          font={fonts.badge}
          index={i}
          // Index keys: a data change morphs each bar to its new place.
          key={i}
          label={
            showValue && rect.value !== null
              ? valueLabelFormatter(rect.value)
              : null
          }
          labelColor={valueLabelColor}
          lineCap={lineCap}
          minBarHeight={bars.stacked ? 0 : minBarHeight}
          morphDuration={morphDuration}
          rect={rect}
          tooltipOpacity={tooltipOpacity}
        />
      ))}
    </Group>
  );
}

function cornerRadius(lineCap: BarLineCap, width: number) {
  if (typeof lineCap === "number") {
    return lineCap;
  }
  return lineCap === "round" ? Math.min(width / 2, 8) : 0;
}

function AnimatedBar({
  rect,
  index,
  baseline,
  color,
  lineCap,
  minBarHeight,
  animated,
  animationType,
  delay,
  duration,
  morphDuration,
  fadedOpacity,
  activeIndex,
  tooltipOpacity,
  label,
  labelColor,
  font,
}: {
  rect: BarRect;
  index: number;
  baseline: number;
  color: string;
  lineCap: BarLineCap;
  minBarHeight: number;
  animated: boolean;
  animationType: BarAnimationType;
  delay: number;
  duration: number;
  morphDuration: number;
  fadedOpacity: number;
  activeIndex: SharedValue<number>;
  tooltipOpacity: SharedValue<number>;
  label: string | null;
  labelColor: string;
  font: SkFont;
}) {
  // Floor short grouped bars; they keep their side of the zero line.
  let { y, height } = rect;
  if (rect.value !== null && height < minBarHeight) {
    y = (rect.value ?? 0) < 0 ? baseline : baseline - minBarHeight;
    height = minBarHeight;
  }

  const x = useSharedValue(rect.x);
  const top = useSharedValue(y);
  const h = useSharedValue(height);
  const w = useSharedValue(rect.width);
  const base = useSharedValue(baseline);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = { duration: morphDuration, easing: CHART_EASING };
    x.value = withTiming(rect.x, t);
    top.value = withTiming(y, t);
    h.value = withTiming(height, t);
    w.value = withTiming(rect.width, t);
    base.value = withTiming(baseline, t);
  }, [
    rect.x,
    rect.width,
    y,
    height,
    baseline,
    morphDuration,
    x,
    top,
    h,
    w,
    base,
  ]);

  // Web enter: per-bar tween on the chart easing, staggered by index.
  const progress = useSharedValue(animated ? 0 : 1);
  // Mount only: replays remount the chart.
  useEffect(() => {
    if (!animated) {
      return;
    }
    progress.value = withDelay(
      delay,
      withTiming(1, { duration, easing: CHART_EASING })
    );
  }, []);

  // Grow scales the bar toward the zero line (stack segments ride along).
  const grow = animationType === "grow";
  const drawnTop = useDerivedValue(() =>
    grow ? base.value + (top.value - base.value) * progress.value : top.value
  );
  const drawnH = useDerivedValue(() =>
    grow ? h.value * progress.value : h.value
  );
  const r = cornerRadius(lineCap, rect.width);
  const radius = useDerivedValue(() =>
    rect.round ? Math.max(0, Math.min(r, w.value / 2, drawnH.value / 2)) : 0
  );

  // Siblings dim while scrubbing; restore on release.
  const dim = useSharedValue(1);
  useAnimatedReaction(
    () =>
      tooltipOpacity.value === 1 && activeIndex.value !== index
        ? fadedOpacity
        : 1,
    (next, prev) => {
      if (next !== prev) {
        dim.value = withTiming(next, { duration: DIM_MS, easing: EASE_IN_OUT });
      }
    }
  );
  const opacity = useDerivedValue(() =>
    grow ? dim.value : dim.value * progress.value
  );

  const textWidth = label ? font.getTextWidth(label) : 0;
  const labelX = useDerivedValue(() => x.value + (w.value - textWidth) / 2);
  const labelY = useDerivedValue(
    () => drawnTop.value + drawnH.value / 2 + font.getSize() * 0.36
  );
  // Only inside bars with room for it; fades in as the bar finishes growing.
  const labelOpacity = useDerivedValue(() => {
    const fits =
      textWidth + LABEL_PAD * 2 <= w.value && LABEL_H <= drawnH.value;
    return fits ? opacity.value * progress.value : 0;
  });

  return (
    <>
      <RoundedRect
        color={color}
        height={drawnH}
        opacity={opacity}
        r={radius}
        width={w}
        x={x}
        y={drawnTop}
      />
      {label ? (
        <Text
          color={labelColor}
          font={font}
          opacity={labelOpacity}
          text={label}
          x={labelX}
          y={labelY}
        />
      ) : null}
    </>
  );
}

export const Bar = withChartPlugin(BarImpl, {
  series: (props, index, theme) => ({
    dataKey: props.dataKey,
    label: props.label ?? props.dataKey,
    stroke:
      props.stroke ??
      props.fill ??
      (index === 0 ? theme.linePrimary : theme.lineSecondary),
    strokeWidth: 0,
    bar: true,
  }),
  yValues: (props, data) => collectValues(data, [props.dataKey]),
});
