"use client";

export interface TreemapLabelsProps {
  /** Show the value under the name where it fits. Default: true */
  showValue?: boolean;
  /** Smallest text size in px. Cells too small for it get no label. Default: 11 */
  minSize?: number;
  /** Text size in px of the largest cells. Default: 17 */
  maxSize?: number;
}

export const TREEMAP_LABEL_DEFAULTS = {
  showValue: true,
  minSize: 11,
  maxSize: 17,
};

/**
 * Names and values inside the cells, wherever the real shape has room.
 * `TreemapChart` reads the props: labels are part of its layout and are drawn
 * inside their cells.
 */
export function TreemapLabels(_props: TreemapLabelsProps) {
  return null;
}

TreemapLabels.displayName = "TreemapLabels";
