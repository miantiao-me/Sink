export type WaterfallKind = "increase" | "decrease" | "total";

export interface WaterfallOptions {
  /** Key holding each row's change. Default: `"value"`. */
  valueKey?: string;
  /** Key that marks a row as a total bar when truthy. Default: `"total"`. */
  totalKey?: string;
  /** Fill for each kind. Defaults: `--chart-positive`, `--chart-negative`,
   * `--chart-line-primary`. */
  colors?: Partial<Record<WaterfallKind, string>>;
}

export interface WaterfallFields {
  /** Running total before this row (the bar's base). */
  waterfallStart: number;
  /** Running total after this row (the bar's end). */
  waterfallEnd: number;
  waterfallKind: WaterfallKind;
  waterfallColor: string;
}

export const WATERFALL_COLORS: Record<WaterfallKind, string> = {
  increase: "var(--chart-positive, var(--color-emerald-500))",
  decrease: "var(--chart-negative, var(--color-red-500))",
  total: "var(--chart-line-primary)",
};

function finiteNumber(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

/** Rows as `BarChart data` accepts them, with the waterfall fields added. */
export type WaterfallRow<T extends object = Record<string, unknown>> = T &
  WaterfallFields &
  Record<string, unknown>;

export function waterfallData<T extends object>(
  data: readonly T[],
  {
    valueKey = "value",
    totalKey = "total",
    colors: colorsProp,
  }: WaterfallOptions = {}
): WaterfallRow<T>[] {
  const colors = { ...WATERFALL_COLORS, ...colorsProp };
  let running = 0;

  return data.map((item) => {
    const row = item as Record<string, unknown>;
    const value = finiteNumber(row[valueKey]);
    let start: number;
    let kind: WaterfallKind;
    if (row[totalKey]) {
      if (value !== undefined) {
        running = value;
      }
      start = 0;
      kind = "total";
    } else {
      start = running;
      running += value ?? 0;
      kind = (value ?? 0) < 0 ? "decrease" : "increase";
    }
    return {
      ...item,
      waterfallStart: start,
      waterfallEnd: running,
      waterfallKind: kind,
      waterfallColor: colors[kind],
    } as WaterfallRow<T>;
  });
}
