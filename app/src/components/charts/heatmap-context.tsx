import type { SkFont } from "@shopify/react-native-skia";
import { createContext, useContext } from "react";
import type { SharedValue } from "react-native-reanimated";
import type { Margin } from "./chart-context";
import type { ChartTheme } from "./theme";

/** One day (or any row) in a column. Same shape as the web heatmap. */
export interface HeatmapBin {
  count: number;
  /** Row index (0 = first row, Sunday in GitHub layout). */
  bin: number;
  date: Date;
}

/** One column (a week, or any category) with its row bins. */
export interface HeatmapColumn {
  bin: number;
  bins: HeatmapBin[];
}

/** Less → More, five levels. */
export type HeatmapLevelColors = readonly [
  string,
  string,
  string,
  string,
  string,
];

/** Flattened cell, indexed `column * rowCount + row`. */
export interface HeatmapCell {
  index: number;
  column: number;
  row: number;
  /** Top-left in px. */
  x: number;
  y: number;
  count: number;
  date: Date;
  level: number;
  color: string;
}

export interface HeatmapFonts {
  axis: SkFont;
  tooltip: SkFont;
  tooltipStrong: SkFont;
}

export interface HeatmapContextValue {
  data: HeatmapColumn[];
  width: number;
  height: number;
  margin: Margin;
  columnCount: number;
  rowCount: number;
  /** Column / row step in px (cell + gap). */
  step: number;
  /** Drawn cell size in px. */
  cellSize: number;
  gap: number;
  /** Grid bottom in px (legend sits below). */
  gridBottom: number;
  /** Sparse: `cells[column * rowCount + row]`, undefined where no bin. */
  cells: (HeatmapCell | undefined)[];
  levelColors: HeatmapLevelColors;
  theme: ChartTheme;
  fonts: HeatmapFonts;
  reducedMotion: boolean;
  animationDuration: number;
  /** 0 → 1 over the whole enter wave. */
  reveal: SharedValue<number>;
  /** Enter wave length in ms (reveal 1 ⇔ this many ms elapsed). */
  revealMs: number;
  /** Per-column wave delay in ms. */
  columnDelays: number[];
  /** Cell under the finger, or -1. */
  activeIndex: SharedValue<number>;
  /** 1 while touching (instant), 0 otherwise. */
  touching: SharedValue<number>;
  /** 0 → 1 dim of the other cells (eased). */
  dim: SharedValue<number>;
}

export const HeatmapContext = createContext<HeatmapContextValue | null>(null);

export function useHeatmap(): HeatmapContextValue {
  const ctx = useContext(HeatmapContext);
  if (!ctx) {
    throw new Error(
      "Heatmap components must be rendered inside <HeatmapChart>."
    );
  }
  return ctx;
}

/** Web `getHeatmapContributionLevel`: 0, 1, 2, 3, 4+. */
export function heatmapLevel(count: number): number {
  if (count <= 0) {
    return 0;
  }
  return Math.min(4, Math.floor(count));
}

const HEX_RE = /^#([0-9a-f]{6})/i;

function parseHex(hex: string): [number, number, number] | null {
  const m = HEX_RE.exec(hex);
  if (!m?.[1]) {
    return null;
  }
  const h = m[1];
  return [
    Number.parseInt(h.slice(0, 2), 16),
    Number.parseInt(h.slice(2, 4), 16),
    Number.parseInt(h.slice(4, 6), 16),
  ];
}

/** `color` at `amount` (0–1) over `base`, in sRGB. Hex in, hex out. */
export function mixHex(color: string, base: string, amount: number): string {
  const a = parseHex(color);
  const b = parseHex(base);
  if (!(a && b)) {
    return color;
  }
  const out = a.map((c, i) =>
    Math.round(c * amount + (b[i] ?? 0) * (1 - amount))
  );
  return `#${out.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

/**
 * Native `--chart-scale-01…05`: an empty swatch, then `color` mixed at
 * 35 / 55 / 78 / 100% over the light or dark mix colour (web tokens).
 */
export function heatmapRamp(color: string, dark: boolean): HeatmapLevelColors {
  const mix = dark ? "#222222" : "#ffffff";
  return [
    dark ? "#2e2e2e" : "#e5e5e5",
    mixHex(color, mix, 0.35),
    mixHex(color, mix, 0.55),
    mixHex(color, mix, 0.78),
    color,
  ];
}

const ordinal = (n: number) => {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) {
    return `${n}th`;
  }
  const suffix = ["th", "st", "nd", "rd"][n % 10] ?? "th";
  return `${n}${n % 10 > 3 ? "th" : suffix}`;
};

/** Web tooltip date — e.g. `Jan 5th 2026`. */
export function formatHeatmapDate(date: Date): string {
  const month = date.toLocaleDateString("en-US", { month: "short" });
  return `${month} ${ordinal(date.getDate())} ${date.getFullYear()}`;
}

/** Web tooltip contribution line — e.g. `3 contributions`. */
export function formatHeatmapCount(count: number): string {
  return `${count} ${count === 1 ? "contribution" : "contributions"}`;
}
