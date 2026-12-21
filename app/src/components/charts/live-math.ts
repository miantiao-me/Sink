import type { SkPathBuilder } from "@shopify/react-native-skia";

/**
 * Pure worklet helpers for the live chart. They take plain numbers / arrays,
 * never shared values: callers read shared values in their own worklet so
 * Reanimated tracks them.
 */

export interface LivePlot {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Pixel x of time `t` (ms) for a window ending at `end` (ms). */
export function liveX(
  t: number,
  end: number,
  windowMs: number,
  plot: LivePlot
): number {
  "worklet";
  return (
    plot.left + ((t - (end - windowMs)) / windowMs) * (plot.right - plot.left)
  );
}

/** Pixel y of `v` for the domain `lo`…`hi`. */
export function liveY(
  v: number,
  lo: number,
  hi: number,
  plot: LivePlot
): number {
  "worklet";
  const span = hi - lo || 1;
  return plot.bottom - ((v - lo) / span) * (plot.bottom - plot.top);
}

/** Linear interpolation of `values` at time `t`; clamps at the ends. */
export function valueAt(times: number[], values: number[], t: number): number {
  "worklet";
  const n = times.length;
  if (n === 0) {
    return Number.NaN;
  }
  if (t <= (times[0] ?? 0)) {
    return values[0] ?? Number.NaN;
  }
  if (t >= (times[n - 1] ?? 0)) {
    return values[n - 1] ?? Number.NaN;
  }
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if ((times[mid] ?? 0) <= t) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  const t0 = times[lo] ?? 0;
  const t1 = times[hi] ?? 0;
  const v0 = values[lo] ?? 0;
  const v1 = values[hi] ?? 0;
  return t1 === t0 ? v0 : v0 + ((v1 - v0) * (t - t0)) / (t1 - t0);
}

/** Index of the time nearest `t`, or -1 when empty. */
export function nearestTimeIndex(times: number[], t: number): number {
  "worklet";
  const n = times.length;
  if (n === 0) {
    return -1;
  }
  let lo = 0;
  let hi = n - 1;
  if (t <= (times[0] ?? 0)) {
    return 0;
  }
  if (t >= (times[hi] ?? 0)) {
    return hi;
  }
  while (hi - lo > 1) {
    const mid = Math.floor((lo + hi) / 2);
    if ((times[mid] ?? 0) < t) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return t - (times[lo] ?? 0) < (times[hi] ?? 0) - t ? lo : hi;
}

/** Slope between two points, 0 when they share an x. */
function slope(x0: number, y0: number, x1: number, y1: number): number {
  "worklet";
  return x1 === x0 ? 0 : (y1 - y0) / (x1 - x0);
}

/** d3 slope3: tangent at the middle point, limited to stay monotone. */
function slope3(
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): number {
  "worklet";
  const h0 = x1 - x0;
  const h1 = x2 - x1;
  const s0 = slope(x0, y0, x1, y1);
  const s1 = slope(x1, y1, x2, y2);
  const p = h0 + h1 === 0 ? 0 : (s0 * h1 + s1 * h0) / (h0 + h1);
  return (
    (Math.sign(s0) + Math.sign(s1)) *
      Math.min(Math.abs(s0), Math.abs(s1), 0.5 * Math.abs(p)) || 0
  );
}

/** d3 `curveMonotoneX` tangents (slope3 inside, slope2 at the ends). */
function monotoneTangents(xs: number[], ys: number[]): number[] {
  "worklet";
  const n = xs.length;
  const x = (i: number) => xs[i] ?? 0;
  const y = (i: number) => ys[i] ?? 0;
  const m: number[] = [];
  for (let i = 1; i < n - 1; i++) {
    m[i] = slope3(x(i - 1), y(i - 1), x(i), y(i), x(i + 1), y(i + 1));
  }
  m[0] = (3 * slope(x(0), y(0), x(1), y(1)) - (m[1] ?? 0)) / 2;
  m[n - 1] =
    (3 * slope(x(n - 2), y(n - 2), x(n - 1), y(n - 1)) - (m[n - 2] ?? 0)) / 2;
  return m;
}

/**
 * Append a monotone-X cubic (d3 `curveMonotoneX`, Fritsch–Carlson) through
 * the points to `b`, starting with a moveTo.
 */
export function monotoneTo(b: SkPathBuilder, xs: number[], ys: number[]) {
  "worklet";
  const n = xs.length;
  if (n === 0) {
    return;
  }
  b.moveTo(xs[0] ?? 0, ys[0] ?? 0);
  if (n === 1) {
    return;
  }
  if (n === 2) {
    b.lineTo(xs[1] ?? 0, ys[1] ?? 0);
    return;
  }
  const m = monotoneTangents(xs, ys);
  for (let i = 0; i < n - 1; i++) {
    const x0 = xs[i] ?? 0;
    const x1 = xs[i + 1] ?? 0;
    const y0 = ys[i] ?? 0;
    const y1 = ys[i + 1] ?? 0;
    const h = (x1 - x0) / 3;
    b.cubicTo(
      x0 + h,
      y0 + (m[i] ?? 0) * h,
      x1 - h,
      y1 - (m[i + 1] ?? 0) * h,
      x1,
      y1
    );
  }
}

/**
 * Nice tick step keeping labels ≥ `minGap` px apart (web `pickNiceInterval`,
 * with the same hysteresis against `prev`).
 */
export function pickNiceInterval(
  range: number,
  height: number,
  minGap: number,
  prev: number
): number {
  if (range <= 0 || height <= 0) {
    return 1;
  }
  const pxPerUnit = height / range;
  if (prev > 0) {
    const px = prev * pxPerUnit;
    if (px >= minGap * 0.5 && px <= minGap * 3) {
      return prev;
    }
  }
  const sets = [
    [2, 2.5, 2],
    [2, 2, 2.5],
    [2.5, 2, 2],
  ];
  let best = Number.POSITIVE_INFINITY;
  for (const divs of sets) {
    let span = 10 ** Math.ceil(Math.log10(range));
    let i = 0;
    let div = divs[0] ?? 2;
    while ((span / div) * pxPerUnit >= minGap) {
      span /= div;
      i++;
      div = divs[i % 3] ?? 2;
    }
    best = Math.min(best, span);
  }
  return Number.isFinite(best) ? best : range / 5;
}
