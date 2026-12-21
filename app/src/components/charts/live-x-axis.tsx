import {
  Group,
  RoundedRect,
  type SkFont,
  Text,
} from "@shopify/react-native-skia";
import { useCallback, useState } from "react";
import {
  type SharedValue,
  useAnimatedReaction,
  useDerivedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useLiveChart } from "./live-line-chart";
import { liveX } from "./live-math";

export interface LiveXAxisProps {
  /** Time labels across the window. Default: the chart's `numXTicks`. */
  numTicks?: number;
  /** Label text from a time in ms (JS thread). Default: HH:MM:SS. */
  formatTime?: (timeMs: number) => string;
  color?: string;
}

export const formatLiveTime = (t: number) =>
  new Date(t).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

/** Web: labels hide within 50px of the time pill and fade back over 20px. */
const PILL_HALF = 50;
const FADE_BUFFER = 20;
const EDGE_INSET = 4;
const PILL_H = 26;
const PILL_PAD = 12;

/**
 * Times at fixed spots across the window (web), re-labelled once a second,
 * plus a time pill that rides the scrub crosshair.
 */
export function LiveXAxis({
  numTicks,
  formatTime = formatLiveTime,
  color,
}: LiveXAxisProps) {
  const {
    width,
    height,
    margin,
    plot,
    theme,
    fonts,
    numXTicks,
    windowMs,
    leadingMs,
    nowMs,
    scrubOpacity,
    scrubTime,
    activePoint,
  } = useLiveChart();
  const count = Math.max(2, numTicks ?? numXTicks);

  // Whole-second clock on the JS thread: labels change at most once a second.
  const [second, setSecond] = useState(0);
  const onSecond = useCallback((s: number) => setSecond(s), []);
  useAnimatedReaction(
    () => Math.floor(nowMs.value / 1000),
    (s, prev) => {
      if (s !== prev) {
        scheduleOnRN(onSecond, s);
      }
    }
  );

  const end = second * 1000 + leadingMs;
  const step = windowMs / (count - 1);
  const plotW = plot.right - plot.left;
  const y = height - margin.bottom / 2 + 4;

  const pillX = useDerivedValue(() =>
    liveX(scrubTime.value, nowMs.value + leadingMs, windowMs, plot)
  );

  return (
    <>
      {Array.from({ length: count }, (_, i) => (
        <XLabel
          canvasWidth={width}
          center={plot.left + (i / (count - 1)) * plotW}
          color={color ?? theme.label}
          font={fonts.axis}
          key={i}
          pillX={pillX}
          scrubOpacity={scrubOpacity}
          text={second === 0 ? "" : formatTime(end - windowMs + i * step)}
          y={y}
        />
      ))}
      {activePoint ? (
        <TimePill
          background={theme.tickerBackground}
          centerY={height - margin.bottom / 2}
          font={fonts.pill}
          foreground={theme.tickerForeground}
          opacity={scrubOpacity}
          text={formatTime(activePoint.time * 1000)}
          width={width}
          x={pillX}
        />
      ) : null}
    </>
  );
}

function XLabel({
  text,
  center,
  canvasWidth,
  y,
  font,
  color,
  pillX,
  scrubOpacity,
}: {
  text: string;
  center: number;
  canvasWidth: number;
  y: number;
  font: SkFont;
  color: string;
  pillX: SharedValue<number>;
  scrubOpacity: SharedValue<number>;
}) {
  const w = font.getTextWidth(text);
  const x = Math.min(
    Math.max(center - w / 2, EDGE_INSET),
    canvasWidth - w - EDGE_INSET
  );
  const mid = x + w / 2;
  const opacity = useDerivedValue(() => {
    const d = Math.abs(mid - pillX.value);
    let near = 1;
    if (d < PILL_HALF) {
      near = 0;
    } else if (d < PILL_HALF + FADE_BUFFER) {
      near = (d - PILL_HALF) / FADE_BUFFER;
    }
    return 1 - scrubOpacity.value * (1 - near);
  });
  return (
    <Text color={color} font={font} opacity={opacity} text={text} x={x} y={y} />
  );
}

function TimePill({
  text,
  x,
  centerY,
  width,
  font,
  background,
  foreground,
  opacity,
}: {
  text: string;
  x: SharedValue<number>;
  centerY: number;
  width: number;
  font: SkFont;
  background: string;
  foreground: string;
  opacity: SharedValue<number>;
}) {
  const tw = font.getTextWidth(text);
  const pw = tw + PILL_PAD * 2;
  const left = useDerivedValue(() =>
    Math.min(Math.max(x.value - pw / 2, EDGE_INSET), width - pw - EDGE_INSET)
  );
  const textX = useDerivedValue(() => left.value + PILL_PAD);
  return (
    <Group opacity={opacity}>
      <RoundedRect
        color={background}
        height={PILL_H}
        r={PILL_H / 2}
        width={pw}
        x={left}
        y={centerY - PILL_H / 2}
      />
      <Text
        color={foreground}
        font={font}
        text={text}
        x={textX}
        y={centerY + 4.5}
      />
    </Group>
  );
}
