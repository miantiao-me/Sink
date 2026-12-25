"use client";

export interface TreemapContoursProps {
  /** Lines in the largest cell, or how close they sit by `size`. Default: 6 */
  lines?: number;
  /**
   * `"value"` gives bigger values more lines. `"size"` spaces lines evenly, so
   * wide cells get more. Default: `"value"`
   */
  by?: "value" | "size";
}

export const TREEMAP_CONTOUR_DEFAULTS = { lines: 6, by: "value" } as const;

/**
 * Height lines inside every cell, like a contour map. `TreemapChart` reads the
 * props: lines are part of its layout and keep clear of the labels.
 */
export function TreemapContours(_props: TreemapContoursProps) {
  return null;
}

TreemapContours.displayName = "TreemapContours";
