import { Group, type SkFont, Text } from "@shopify/react-native-skia";
import { useEffect, useMemo } from "react";
import {
  type SharedValue,
  useAnimatedReaction,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";
import { CHART_EASING, EASE_IN_OUT } from "./motion";
import {
  RING_DIM_MS,
  RING_FADED_OPACITY,
  RING_PROGRESS_DELAY_MS,
  RING_PROGRESS_STAGGER_MS,
  type RingData,
  useRing,
} from "./ring-context";
import { type ArcTextAnchor, arcStartLabelLayout } from "./ring-geometry";

export interface RingLabelsProps {
  /** Label per ring. Default: `data[index].label`. */
  format?: (data: RingData, index: number) => string;
  /** Colour each label like its ring. Default: false (theme label). */
  colorByRing?: boolean;
  /** Default: theme label. */
  color?: string;
  /** Distance before each ring's start, px. Default: 0.6 × font size. */
  offset?: number;
}

/**
 * A label just before each ring's start angle, lined up with its ring.
 * Best on partial arcs (e.g. 270° or semicircles); arcs starting at 3 or
 * 9 o'clock rotate the text upright along the start edge.
 */
export function RingLabels({
  format,
  colorByRing = false,
  color,
  offset,
}: RingLabelsProps) {
  const {
    data,
    startAngle,
    endAngle,
    getRingRadii,
    getColor,
    theme,
    fonts,
    animationDuration,
    reducedMotion,
    activeIndex,
  } = useRing();
  const fontSize = fonts.label.getSize();
  const layout = useMemo(
    () => arcStartLabelLayout(startAngle, endAngle, offset ?? fontSize * 0.6),
    [startAngle, endAngle, offset, fontSize]
  );

  return (
    <Group>
      {data.map((ring, index) => {
        const { innerRadius, outerRadius } = getRingRadii(index);
        const { x, y } = layout.position((innerRadius + outerRadius) / 2);
        return (
          <RingLabel
            activeIndex={activeIndex}
            anchor={layout.anchor}
            color={colorByRing ? getColor(index) : (color ?? theme.label)}
            duration={animationDuration}
            font={fonts.label}
            index={index}
            instant={reducedMotion}
            key={ring.label}
            text={format ? format(ring, index) : ring.label}
            vertical={layout.vertical}
            x={x}
            y={y}
          />
        );
      })}
    </Group>
  );
}

function RingLabel({
  index,
  text,
  color,
  x,
  y,
  anchor,
  vertical,
  font,
  duration,
  instant,
  activeIndex,
}: {
  index: number;
  text: string;
  color: string;
  x: number;
  y: number;
  anchor: ArcTextAnchor;
  vertical: boolean;
  font: SkFont;
  duration: number;
  instant: boolean;
  activeIndex: SharedValue<number>;
}) {
  // Fades in as its ring's progress starts (same delay as `Ring`), then
  // dims with it.
  const opacity = useSharedValue(instant ? 1 : 0);
  // Mount only: replays remount the chart.
  useEffect(() => {
    if (instant) {
      return;
    }
    opacity.value = withDelay(
      RING_PROGRESS_DELAY_MS + index * RING_PROGRESS_STAGGER_MS,
      withTiming(1, { duration, easing: CHART_EASING })
    );
  }, [duration, index, instant, opacity]);
  useAnimatedReaction(
    () => activeIndex.value,
    (active, prev) => {
      if (prev === null) {
        return;
      }
      opacity.value = withTiming(
        active >= 0 && active !== index ? RING_FADED_OPACITY : 1,
        { duration: RING_DIM_MS, easing: EASE_IN_OUT }
      );
    }
  );

  const width = font.getTextWidth(text);
  let dx = -width / 2;
  if (anchor === "start") {
    dx = 0;
  } else if (anchor === "end") {
    dx = -width;
  }
  const baseline = font.getSize() * 0.35;
  return (
    <Group
      opacity={opacity}
      origin={{ x, y }}
      transform={vertical ? [{ rotate: -Math.PI / 2 }] : []}
    >
      <Text color={color} font={font} text={text} x={x + dx} y={y + baseline} />
    </Group>
  );
}
