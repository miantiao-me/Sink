import {
  darkChartTheme,
  lightChartTheme,
  type ChartTheme,
} from "@/components/charts";

export type AppearanceMode = "system" | "light" | "dark";
export type ResolvedColorScheme = "light" | "dark";

export type ChartPaletteId =
  | "primary"
  | "ocean"
  | "sunset"
  | "grove"
  | "vivid"
  | "monochrome";

export interface ChartPaletteDefinition {
  id: ChartPaletteId;
  name: string;
  light: [string, string, string, string, string];
  dark: [string, string, string, string, string];
}

/**
 * Sink default high-contrast palette (Indigo + Emerald for accessible light
 * and dark readability) plus Bklit UI's five additional official palettes
 * (`https://bklit.com/docs/theming`).
 */
export const BKLIT_PALETTES: readonly ChartPaletteDefinition[] = [
  {
    id: "primary",
    name: "Sink Default",
    light: ["#6366f1", "#009966", "#6a3b9e", "#6c7b82", "#f59e0b"],
    dark: ["#6366f1", "#34d399", "#8b5cf6", "#94a3b8", "#fbbf24"],
  },
  {
    id: "ocean",
    name: "Ocean",
    light: ["#2563eb", "#06b6d4", "#14b8a6", "#4f46e5", "#38bdf8"],
    dark: ["#3b82f6", "#22d3ee", "#2dd4bf", "#818cf8", "#7dd3fc"],
  },
  {
    id: "sunset",
    name: "Sunset",
    light: ["#f97316", "#f43f5e", "#f59e0b", "#9333ea", "#ec4899"],
    dark: ["#fb923c", "#fb7185", "#fbbf24", "#c084fc", "#f472b6"],
  },
  {
    id: "grove",
    name: "Grove",
    light: ["#10b981", "#84cc16", "#14b8a6", "#f59e0b", "#78716c"],
    dark: ["#34d399", "#a3e635", "#2dd4bf", "#fbbf24", "#a8a29e"],
  },
  {
    id: "vivid",
    name: "Vivid",
    light: ["#7c3aed", "#ec4899", "#06b6d4", "#84cc16", "#f97316"],
    dark: ["#a78bfa", "#f472b6", "#22d3ee", "#a3e635", "#fb923c"],
  },
  {
    id: "monochrome",
    name: "Monochrome",
    light: ["#18181b", "#52525b", "#71717a", "#a1a1aa", "#d4d4d8"],
    dark: ["#fafafa", "#d4d4d8", "#a1a1aa", "#71717a", "#52525b"],
  },
] as const;

export interface BklitSurfaceTokens {
  bg: string;
  card: string;
  cardPressed: string;
  surfaceMuted: string;
  surfacePressed: string;
  border: string;
  fg: string;
  muted: string;
  subtle: string;
  primary: string;
  primaryFg: string;
  positive: string;
  positiveBg: string;
  negative: string;
  negativeBg: string;
  warning: string;
  warningBg: string;
  segmentTrack: string;
  segmentThumb: string;
  toastBg: string;
  toastFg: string;
}

export const LIGHT_SURFACE: BklitSurfaceTokens = {
  bg: "#f5f5f7",
  card: "#ffffff",
  cardPressed: "#f1f1f4",
  surfaceMuted: "rgba(0, 0, 0, 0.04)",
  surfacePressed: "rgba(0, 0, 0, 0.07)",
  border: "#e5e5e5",
  fg: "#0a0a0a",
  muted: "#737373",
  subtle: "#a3a3a3",
  primary: "#18181b",
  primaryFg: "#ffffff",
  positive: "#10b981",
  positiveBg: "rgba(16, 185, 129, 0.12)",
  negative: "#ef4444",
  negativeBg: "rgba(239, 68, 68, 0.12)",
  warning: "#f59e0b",
  warningBg: "rgba(245, 158, 11, 0.12)",
  segmentTrack: "rgba(0, 0, 0, 0.055)",
  segmentThumb: "#ffffff",
  toastBg: "#18181b",
  toastFg: "#fafafa",
};

export const DARK_SURFACE: BklitSurfaceTokens = {
  bg: "#000000",
  card: "#0f0f10",
  cardPressed: "#1b1b1e",
  surfaceMuted: "rgba(255, 255, 255, 0.06)",
  surfacePressed: "rgba(255, 255, 255, 0.1)",
  border: "#232325",
  fg: "#fafafa",
  muted: "#a3a3a3",
  subtle: "#666666",
  primary: "#fafafa",
  primaryFg: "#0a0a0a",
  positive: "#10b981",
  positiveBg: "rgba(16, 185, 129, 0.16)",
  negative: "#ef4444",
  negativeBg: "rgba(239, 68, 68, 0.16)",
  warning: "#f59e0b",
  warningBg: "rgba(245, 158, 11, 0.16)",
  segmentTrack: "rgba(255, 255, 255, 0.08)",
  segmentThumb: "#1f1f23",
  toastBg: "#fafafa",
  toastFg: "#0a0a0a",
};

export const BKLIT_RADIUS = {
  card: 20,
  control: 12,
  chip: 10,
  pill: 9999,
} as const;

export const BKLIT_SPACING = {
  screen: 16,
  cardGap: 12,
  cardPad: 16,
  sectionGap: 20,
} as const;

export function getPaletteDefinition(
  id: ChartPaletteId
): ChartPaletteDefinition {
  return BKLIT_PALETTES.find((p) => p.id === id) ?? BKLIT_PALETTES[0];
}

export function buildChartTheme(
  scheme: ResolvedColorScheme,
  paletteId: ChartPaletteId
): ChartTheme & { series: [string, string, string, string, string] } {
  const base = scheme === "dark" ? darkChartTheme : lightChartTheme;
  const palette = getPaletteDefinition(paletteId);
  const series = scheme === "dark" ? palette.dark : palette.light;
  return {
    ...base,
    // Override malformed 3-argument rgba() strings in vendored Bklit native theme.ts
    segmentBackground:
      scheme === "dark"
        ? "rgba(255, 255, 255, 0.08)"
        : "rgba(176, 176, 176, 0.12)",
    segmentLine:
      scheme === "dark"
        ? "rgba(255, 255, 255, 0.25)"
        : "rgba(80, 80, 80, 0.35)",
    linePrimary: series[0],
    lineSecondary: series[1],
    chart3: series[2],
    chart5: series[4],
    series,
  };
}
