import type { SkFont } from "@shopify/react-native-skia";
import { createContext, useContext } from "react";
import type { SharedValue } from "react-native-reanimated";
import type { ChartTheme } from "./theme";

export interface RingData {
  /** Display label for the ring. */
  label: string;
  /** Current value. */
  value: number;
  /** Value that fills the ring (progress = value / maxValue). */
  maxValue: number;
  /** Colour override; falls back to the palette. */
  color?: string;
}

/** Track colour behind each ring (web `--border`). */
export const RING_TRACK = {
  light: "rgba(0, 0, 0.08)",
  dark: "rgba(255, 255, 0.08)",
};

/** Web `--chart-1` … `--chart-5`, resolved for Skia. */
export function ringPalette(theme: ChartTheme): string[] {
  return [
    theme.linePrimary,
    theme.lineSecondary,
    theme.chart3,
    "#6b7c84",
    theme.chart5,
  ];
}

export interface RingContextValue {
  data: RingData[];
  /** Square canvas size in px. */
  size: number;
  /** Ring stroke width after fitting to `size`. */
  strokeWidth: number;
  ringGap: number;
  baseInnerRadius: number;
  startAngle: number;
  endAngle: number;
  totalValue: number;
  /** Band radii of ring `index`. */
  getRingRadii: (index: number) => { innerRadius: number; outerRadius: number };
  getColor: (index: number) => string;
  trackColor: string;
  theme: ChartTheme;
  fonts: { label: SkFont };
  animationDuration: number;
  reducedMotion: boolean;
  /** Ring under the finger, or -1. */
  activeIndex: SharedValue<number>;
}

export const RingContext = createContext<RingContextValue | null>(null);

export function useRing(): RingContextValue {
  const ctx = useContext(RingContext);
  if (!ctx) {
    throw new Error("Ring components must be rendered inside <RingChart>.");
  }
  return ctx;
}

/** Web ring stagger: tracks expand 80 ms apart, progress starts at 600 ms. */
export const RING_EXPAND_STAGGER_MS = 80;
export const RING_PROGRESS_DELAY_MS = 600;
export const RING_PROGRESS_STAGGER_MS = 100;
/** Web hover: 1.03 hovered, 1.02 rings outside it, 0.35 the rest. */
export const RING_HOVER_SPRING = { stiffness: 400, damping: 25, mass: 1 };
export const RING_FADED_OPACITY = 0.35;
export const RING_DIM_MS = 150;
