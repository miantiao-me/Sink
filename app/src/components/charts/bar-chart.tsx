import { max, min } from "d3-array";
import { type ScaleLinear, scaleBand, scaleLinear, scaleTime } from "d3-scale";
import { useCallback } from "react";
import { type BarLayout, type BarRect, getValue } from "./chart-context";
import {
  type ChartLayout,
  type ChartLayoutArgs,
  ChartShell,
  type TimeSeriesChartProps,
} from "./time-series-chart";

export interface BarChartProps
  extends Omit<TimeSeriesChartProps, "xDomain" | "onSelectionChange"> {
  /** Key for the category axis. Dates format as "Jan 5". Default: "name". */
  xDataKey?: string;
  /** Gap between category groups, as a fraction of the band (0–1). Default: 0.2. */
  barGap?: number;
  /** Fixed bar group width in px. Default: fills the band. */
  barWidth?: number;
  /** Gap between grouped series in px. Default: 4. */
  groupGap?: number;
  /** Stack series instead of grouping them. Default: false. */
  stacked?: boolean;
  /** Gap between stacked segments in px. Default: 0. */
  stackGap?: number;
}

const shortDate = (date: Date) =>
  date.toLocaleDateString("en-US", { month: "short", day: "numeric" });

function categoryLabel(value: unknown): string {
  if (value instanceof Date) {
    return shortDate(value);
  }
  return String(value ?? "");
}

interface BarOptions {
  barGap: number;
  barWidth?: number;
  groupGap: number;
  stacked: boolean;
  stackGap: number;
}

export interface Columns {
  keys: string[];
  lefts: number[];
  bandwidth: number;
  yScale: ScaleLinear<number, number>;
  rects: Record<string, BarRect[]>;
  dots: BarLayout["dots"];
}

/** Positive and negative stack totals per datum (stacks split by sign). */
export function stackTotals(data: Record<string, unknown>[], keys: string[]) {
  const out: number[] = [];
  for (const d of data) {
    let pos = 0;
    let neg = 0;
    for (const key of keys) {
      const v = getValue(d, key) ?? 0;
      if (v >= 0) {
        pos += v;
      } else {
        neg += v;
      }
    }
    out.push(pos, neg);
  }
  return out;
}

/** One stacked column: positives up from zero, negatives down. */
export function stackColumn(
  c: Columns,
  d: Record<string, unknown>,
  i: number,
  stackGap: number
) {
  const ends = { pos: 0, neg: 0 };
  const outer = { pos: -1, neg: -1 };
  c.keys.forEach((key, k) => {
    const value = getValue(d, key);
    const v = value ?? 0;
    const side = v >= 0 ? "pos" : "neg";
    const start = ends[side];
    const end = start + v;
    ends[side] = end;
    const y0 = c.yScale(start);
    const y1 = c.yScale(end);
    // Inset away from the previous segment on this side to leave the gap.
    const trim = outer[side] >= 0 ? Math.min(stackGap, Math.abs(y1 - y0)) : 0;
    c.rects[key]?.push({
      x: c.lefts[i] ?? 0,
      y: Math.min(y0, y1) + (v < 0 ? trim : 0),
      width: c.bandwidth,
      height: Math.max(0, Math.abs(y1 - y0) - trim),
      value,
      round: stackGap > 0,
    });
    c.dots[key]?.ys.push(value === null ? Number.NaN : y1);
    if (v !== 0) {
      outer[side] = k;
    }
  });
  // Round the outermost segment on each side of zero.
  for (const k of [outer.pos, outer.neg]) {
    const rect = c.rects[c.keys[k] ?? ""]?.[i];
    if (rect) {
      rect.round = true;
    }
  }
}

/** One group: series side by side, `groupGap` apart. */
export function groupColumn(
  c: Columns,
  d: Record<string, unknown>,
  i: number,
  groupGap: number
) {
  const count = c.keys.length;
  const gap = count > 1 ? groupGap : 0;
  const w = Math.max(0, (c.bandwidth - gap * (count - 1)) / count);
  const baseline = c.yScale(0);
  c.keys.forEach((key, k) => {
    const value = getValue(d, key);
    const y = c.yScale(value ?? 0);
    const offset = k * (w + gap);
    c.rects[key]?.push({
      x: (c.lefts[i] ?? 0) + offset,
      y: Math.min(y, baseline),
      width: w,
      height: Math.abs(baseline - y),
      value,
      round: true,
    });
    const dots = c.dots[key];
    if (dots) {
      dots.xOffset = offset + w / 2 - c.bandwidth / 2;
      dots.ys.push(value === null ? Number.NaN : y);
    }
  });
}

/** Category band per datum; grouped or stacked rects per `<Bar>` series. */
function barLayout(
  { data, xDataKey, inputs, margin, width, height }: ChartLayoutArgs,
  { barGap, barWidth, groupGap, stacked, stackGap }: BarOptions
): ChartLayout {
  const n = data.length;
  const categories = data.map((d) => categoryLabel(d[xDataKey]));
  const keys = inputs.series.filter((s) => s.bar).map((s) => s.dataKey);

  // Band by index so repeated labels still get their own bar.
  const band = scaleBand<number>()
    .domain(data.map((_, i) => i))
    .range([margin.left, Math.max(margin.left, width - margin.right)])
    .padding(barGap);
  const bandwidth = barWidth ?? band.bandwidth();
  const inset = (band.bandwidth() - bandwidth) / 2;
  const lefts = data.map((_, i) => (band(i) ?? 0) + inset);
  const xs = lefts.map((x) => x + bandwidth / 2);

  const values = [
    ...inputs.yValues,
    ...(stacked ? stackTotals(data, keys) : []),
  ];
  const lo = Math.min(0, min(values) ?? 0);
  const hi = Math.max(0, max(values) ?? 1);
  const yScale = scaleLinear()
    .domain([lo, hi === lo ? lo + 1 : hi])
    .nice()
    .range([Math.max(margin.top, height - margin.bottom), margin.top]);

  const cols: Columns = {
    keys,
    lefts,
    bandwidth,
    yScale,
    rects: Object.fromEntries(keys.map((k) => [k, []])),
    dots: Object.fromEntries(keys.map((k) => [k, { xOffset: 0, ys: [] }])),
  };
  data.forEach((d, i) => {
    if (stacked) {
      stackColumn(cols, d, i, stackGap);
    } else {
      groupColumn(cols, d, i, groupGap);
    }
  });

  // Not a time axis: an index → band-centre scale keeps time-based
  // children from crashing. Use Bar* components on a bar chart.
  const xScale = scaleTime()
    .domain([new Date(0), new Date(Math.max(1, n - 1))])
    .range(
      n > 1 ? [xs[0] ?? 0, xs.at(-1) ?? 0] : [xs[0] ?? 0, (xs[0] ?? 0) + 1]
    );

  return {
    xScale,
    yScale,
    xs,
    categories,
    bars: {
      bandwidth,
      baseline: yScale(0),
      stacked,
      rects: cols.rects,
      dots: cols.dots,
    },
  };
}

/**
 * Vertical bar chart. Compose with `<Bar>`, `<Grid>`, `<BarXAxis>` and
 * `<ChartTooltip>`; drag to scrub categories.
 */
export function BarChart({
  xDataKey = "name",
  barGap = 0.2,
  barWidth,
  groupGap = 4,
  stacked = false,
  stackGap = 0,
  ...props
}: BarChartProps) {
  const computeLayout = useCallback(
    (args: ChartLayoutArgs) =>
      barLayout(args, { barGap, barWidth, groupGap, stacked, stackGap }),
    [barGap, barWidth, groupGap, stacked, stackGap]
  );
  return (
    <ChartShell {...props} computeLayout={computeLayout} xDataKey={xDataKey} />
  );
}
