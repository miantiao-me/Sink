import { BlurMask, Group, Path } from "@shopify/react-native-skia";
import { useEffect, useMemo, useRef } from "react";
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { CHART_EASING, DATA_TWEEN_MS, EASE_IN_OUT } from "./motion";
import {
  RING_DIM_MS,
  RING_EXPAND_STAGGER_MS,
  RING_FADED_OPACITY,
  RING_HOVER_SPRING,
  RING_PROGRESS_DELAY_MS,
  RING_PROGRESS_STAGGER_MS,
  useRing,
} from "./ring-context";
import { arcStrokePath } from "./ring-geometry";

export type RingLineCap = "round" | "butt";

export interface RingProps {
  /** Which `data` entry this ring draws. */
  index: number;
  /** Default: `data[index].color`, then the palette. */
  color?: string;
  /** Play the enter animation. Default: true. */
  animate?: boolean;
  /** Soft glow behind the touched ring. Default: true. */
  showGlow?: boolean;
  /** Default: "round". */
  lineCap?: RingLineCap;
  /** Morph duration in ms when the value changes. Default: 500. */
  morphDuration?: number;
}

/**
 * One progress ring: a track, then the progress arc sweeping in after the
 * track expands. Touching it scales it up (rings outside it nudge out) and
 * dims the rest, like web hover.
 */
export function Ring({
  index,
  color: colorProp,
  animate = true,
  showGlow = true,
  lineCap = "round",
  morphDuration = DATA_TWEEN_MS,
}: RingProps) {
  const {
    data,
    getRingRadii,
    getColor,
    trackColor,
    strokeWidth,
    startAngle,
    endAngle,
    animationDuration,
    reducedMotion,
    activeIndex,
  } = useRing();
  const ring = data[index];
  const { innerRadius, outerRadius } = getRingRadii(index);
  const radius = (innerRadius + outerRadius) / 2;
  const color = colorProp ?? getColor(index);
  const path = useMemo(
    () => arcStrokePath(radius, startAngle, endAngle),
    [radius, startAngle, endAngle]
  );

  const fraction = ring
    ? Math.min(1, Math.max(0, ring.value / (ring.maxValue || 1)))
    : 0;
  const animated = animate && !reducedMotion;

  // Value morph after the first render.
  const shown = useSharedValue(fraction);
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    shown.value = withTiming(fraction, {
      duration: morphDuration,
      easing: CHART_EASING,
    });
  }, [fraction, morphDuration, shown]);

  // Web enter: tracks expand 80 ms apart, progress sweeps from 600 ms.
  const expand = useSharedValue(animated ? 0 : 1);
  const sweep = useSharedValue(animated ? 0 : 1);
  // Mount only: replays remount the chart.
  useEffect(() => {
    if (!animated) {
      return;
    }
    const tween = { duration: animationDuration, easing: CHART_EASING };
    expand.value = withDelay(
      index * RING_EXPAND_STAGGER_MS,
      withTiming(1, tween)
    );
    sweep.value = withDelay(
      RING_PROGRESS_DELAY_MS + index * RING_PROGRESS_STAGGER_MS,
      withTiming(1, tween)
    );
  }, [animated, animationDuration, expand, index, sweep]);

  // Touch: 1.03 on the ring, 1.02 on rings outside it, others dim.
  const hoverScale = useSharedValue(1);
  const opacity = useSharedValue(1);
  const glow = useSharedValue(0);
  useAnimatedReaction(
    () => activeIndex.value,
    (active) => {
      let s = 1;
      if (active === index) {
        s = 1.03;
      } else if (active >= 0 && active < index) {
        s = 1.02;
      }
      hoverScale.value = reducedMotion ? s : withSpring(s, RING_HOVER_SPRING);
      const dim = { duration: RING_DIM_MS, easing: EASE_IN_OUT };
      opacity.value = withTiming(
        active >= 0 && active !== index ? RING_FADED_OPACITY : 1,
        dim
      );
      glow.value = withTiming(active === index ? 0.55 : 0, dim);
    }
  );

  const transform = useDerivedValue(() => [
    { scale: expand.value * hoverScale.value },
  ]);
  const end = useDerivedValue(() => shown.value * sweep.value);
  // A zero-length round cap still draws a dot; hide it.
  const progressOpacity = useDerivedValue(() => (end.value > 0.002 ? 1 : 0));
  const glowOpacity = useDerivedValue(() => glow.value * progressOpacity.value);

  if (!ring) {
    return null;
  }
  const cap = lineCap === "round" ? "round" : "butt";

  return (
    <Group opacity={opacity} transform={transform}>
      <Path
        color={trackColor}
        path={path}
        strokeCap={cap}
        strokeWidth={strokeWidth}
        style="stroke"
      />
      {showGlow ? (
        <Path
          color={color}
          end={end}
          opacity={glowOpacity}
          path={path}
          strokeCap={cap}
          strokeWidth={strokeWidth}
          style="stroke"
        >
          <BlurMask blur={12} style="normal" />
        </Path>
      ) : null}
      <Path
        color={color}
        end={end}
        opacity={progressOpacity}
        path={path}
        strokeCap={cap}
        strokeWidth={strokeWidth}
        style="stroke"
      />
    </Group>
  );
}
