export interface BoxPlotOptions {
  /** Key holding each row's samples (an array of numbers). Default: `"values"`. */
  valuesKey?: string;
  /** Whisker reach in IQRs, or `"minmax"` for the full range. Default: 1.5 */
  whisker?: number | "minmax";
}

export interface BoxPlotFields {
  /** Lower whisker end. */
  boxMin: number;
  /** First quartile: the bottom of the box. */
  boxQ1: number;
  boxMedian: number;
  /** Third quartile: the top of the box. */
  boxQ3: number;
  /** Upper whisker end. */
  boxMax: number;
  boxMean: number;
  /** Number of samples. */
  boxCount: number;
  /** Samples beyond the whiskers. */
  boxOutliers: number[];
}

/** Rows as `BarChart data` accepts them, with the box plot fields added. */
export type BoxPlotRow<T extends object = Record<string, unknown>> = T &
  BoxPlotFields &
  Record<string, unknown>;

/** Quantile of sorted samples with linear interpolation (R type 7, d3's). */
export function quantileSorted(sorted: readonly number[], p: number): number {
  const n = sorted.length;
  if (n === 0) {
    return Number.NaN;
  }
  const h = (n - 1) * p;
  const lo = Math.floor(h);
  const a = sorted[lo] as number;
  const b = sorted[Math.min(lo + 1, n - 1)] as number;
  return a + (h - lo) * (b - a);
}

function finiteSamples(value: unknown): number[] {
  if (!Array.isArray(value)) {
    return [];
  }
  return value.filter(
    (v): v is number => typeof v === "number" && Number.isFinite(v)
  );
}

/** Summary statistics for one set of samples. */
export function boxPlotStats(
  samples: readonly number[],
  whisker: number | "minmax" = 1.5
): BoxPlotFields {
  const sorted = finiteSamples(samples).sort((a, b) => a - b);
  const n = sorted.length;
  if (n === 0) {
    return {
      boxMin: Number.NaN,
      boxQ1: Number.NaN,
      boxMedian: Number.NaN,
      boxQ3: Number.NaN,
      boxMax: Number.NaN,
      boxMean: Number.NaN,
      boxCount: 0,
      boxOutliers: [],
    };
  }
  const q1 = quantileSorted(sorted, 0.25);
  const median = quantileSorted(sorted, 0.5);
  const q3 = quantileSorted(sorted, 0.75);
  const mean = sorted.reduce((sum, v) => sum + v, 0) / n;

  if (whisker === "minmax") {
    return {
      boxMin: sorted[0] as number,
      boxQ1: q1,
      boxMedian: median,
      boxQ3: q3,
      boxMax: sorted[n - 1] as number,
      boxMean: mean,
      boxCount: n,
      boxOutliers: [],
    };
  }

  const reach = (q3 - q1) * whisker;
  const lowFence = q1 - reach;
  const highFence = q3 + reach;
  const inside = sorted.filter((v) => v >= lowFence && v <= highFence);
  return {
    // The box itself is always inside the fences, so `inside` is never empty.
    boxMin: Math.min(inside[0] ?? q1, q1),
    boxQ1: q1,
    boxMedian: median,
    boxQ3: q3,
    boxMax: Math.max(inside.at(-1) ?? q3, q3),
    boxMean: mean,
    boxCount: n,
    boxOutliers: sorted.filter((v) => v < lowFence || v > highFence),
  };
}

export function boxPlotData<T extends object>(
  data: readonly T[],
  { valuesKey = "values", whisker = 1.5 }: BoxPlotOptions = {}
): BoxPlotRow<T>[] {
  return data.map(
    (item) =>
      ({
        ...item,
        ...boxPlotStats(
          finiteSamples((item as Record<string, unknown>)[valuesKey]),
          whisker
        ),
      }) as BoxPlotRow<T>
  );
}
