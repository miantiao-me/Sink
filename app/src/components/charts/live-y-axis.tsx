import { type SkFont, Text } from "@shopify/react-native-skia";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  type SharedValue,
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import { useLiveChart } from "./live-line-chart";
import { type LivePlot, liveY, pickNiceInterval } from "./live-math";

/** Labels fade out this close to the top / bottom of the plot (web). */
const EDGE_FADE_PX = 28;
/** Re-pick ticks once the eased domain drifts this share of its span. */
const DRIFT = 0.02;

export interface LiveTickOptions {
  /** Minimum px between ticks. Default: 36. */
  minGap?: number;
  /** Allow decimal tick values. Default: true. */
  allowDecimals?: boolean;
}

/**
 * Nice tick values for the eased y domain (web `useLiveYAxisTickValues`).
 * The set only changes when the domain drifts past a tick; positions follow
 * the domain every frame on the UI thread.
 */
export function useLiveYTicks({
  minGap = 36,
  allowDecimals = true,
}: LiveTickOptions = {}): number[] {
  const { yMin, yMax, plot } = useLiveChart();
  // Filled by the first reaction run (no `.value` reads during render).
  const [domain, setDomain] = useState<[number, number]>([0, 0]);
  const onDomain = useCallback((lo: number, hi: number) => {
    setDomain([lo, hi]);
  }, []);
  const last = useSharedValue<[number, number]>([0, 0]);
  useAnimatedReaction(
    () => [yMin.value, yMax.value] as const,
    ([lo, hi]) => {
      const [l0, h0] = last.value;
      const tol = (hi - lo) * DRIFT;
      if (Math.abs(lo - l0) > tol || Math.abs(hi - h0) > tol) {
        last.value = [lo, hi];
        scheduleOnRN(onDomain, lo, hi);
      }
    }
  );

  const prev = useRef(0);
  return useMemo(() => {
    const [lo, hi] = domain;
    const range = hi - lo;
    const step = pickNiceInterval(
      range,
      plot.bottom - plot.top,
      minGap,
      prev.current
    );
    prev.current = step;
    if (!(step > 0 && range > 0)) {
      return [];
    }
    // A step of margin each side covers the drift until the next re-pick.
    const out: number[] = [];
    const first = Math.ceil((lo - step) / step) * step;
    for (let v = first; v <= hi + step; v += step) {
      const rounded = Math.round(v * 1e10) / 1e10;
      if (allowDecimals || Number.isInteger(rounded)) {
        out.push(rounded);
      }
    }
    return out;
  }, [domain, plot, minGap, allowDecimals]);
}

export interface LiveYAxisProps extends LiveTickOptions {
  /** Side of the plot. Default: "left" (needs `margin.left`). */
  position?: "left" | "right";
  /** Label text (JS thread). Default: 2 decimals. */
  formatValue?: (value: number) => string;
  color?: string;
}

const defaultFormat = (v: number) => v.toFixed(2);

/** Value labels that slide with the eased y domain and fade at the edges. */
export function LiveYAxis({
  position = "left",
  formatValue = defaultFormat,
  color,
  ...tickOptions
}: LiveYAxisProps) {
  const { plot, theme, fonts, yMin, yMax } = useLiveChart();
  const ticks = useLiveYTicks(tickOptions);
  return (
    <>
      {ticks.map((v) => (
        <YLabel
          color={color ?? theme.label}
          font={fonts.axis}
          key={v}
          plot={plot}
          position={position}
          text={formatValue(v)}
          value={v}
          yMax={yMax}
          yMin={yMin}
        />
      ))}
    </>
  );
}

function YLabel({
  value,
  text,
  plot,
  position,
  font,
  color,
  yMin,
  yMax,
}: {
  value: number;
  text: string;
  plot: LivePlot;
  position: "left" | "right";
  font: SkFont;
  color: string;
  yMin: SharedValue<number>;
  yMax: SharedValue<number>;
}) {
  const w = font.getTextWidth(text);
  const x = position === "left" ? plot.left - 8 - w : plot.right + 8;
  const y = useDerivedValue(
    () => liveY(value, yMin.value, yMax.value, plot) + 4
  );
  const opacity = useDerivedValue(() => {
    const py = liveY(value, yMin.value, yMax.value, plot);
    const fromEdge = Math.min(py - plot.top, plot.bottom - py);
    if (fromEdge <= 0) {
      return 0;
    }
    return Math.min(1, fromEdge / EDGE_FADE_PX);
  });
  return (
    <Text color={color} font={font} opacity={opacity} text={text} x={x} y={y} />
  );
}
