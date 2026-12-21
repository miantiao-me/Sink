"use client";

import { createContext, useContext } from "react";

/**
 * Geometry of a polar chart (pie, ring, …) for children that paint relative
 * to it, such as `DitherPattern kind="radial"`. Coordinates are centred: the
 * chart draws its arcs around (0, 0).
 */
export interface PolarFrame {
  outerRadius: number;
  innerRadius: number;
  /** Where arcs start, radians (0 = 12 o'clock, clockwise). */
  startAngle: number;
}

export const PolarFrameContext = createContext<PolarFrame | null>(null);

export function usePolarFrame(): PolarFrame | null {
  return useContext(PolarFrameContext);
}
