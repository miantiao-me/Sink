import { Skia, type SkPath } from "@shopify/react-native-skia";

/**
 * Polar helpers for the ring chart, ported from web `arc-geometry.ts`.
 * Angles are radians, 0 at 12 o'clock, increasing clockwise.
 */

export const TAU = Math.PI * 2;

/** Point on a circle where angle 0 is 12 o'clock and angles run clockwise. */
export function polarToCartesian(angle: number, radius: number) {
  return { x: radius * Math.sin(angle), y: -radius * Math.cos(angle) };
}

/** True when the arc `start → end` covers the whole turn. */
export function isFullArc(startAngle: number, endAngle: number): boolean {
  return Math.abs(endAngle - startAngle) >= TAU - 1e-6;
}

/** Skia measures degrees from 3 o'clock; ours start at 12. */
function toSkiaDegrees(angle: number) {
  return ((angle - Math.PI / 2) * 180) / Math.PI;
}

/**
 * Open arc of `radius` around (0, 0), for stroking. A full turn stops just
 * short of 360° so Skia keeps it a trimmable arc rather than an oval.
 */
export function arcStrokePath(
  radius: number,
  startAngle: number,
  endAngle: number
): SkPath {
  const sweep = ((endAngle - startAngle) * 180) / Math.PI;
  const clamped = Math.sign(sweep) * Math.min(Math.abs(sweep), 359.99);
  const b = Skia.PathBuilder.Make();
  b.addArc(
    { x: -radius, y: -radius, width: radius * 2, height: radius * 2 },
    toSkiaDegrees(startAngle),
    clamped
  );
  return b.build();
}

export type ArcTextAnchor = "start" | "middle" | "end";

/**
 * Where a label sits just before an arc's start, lined up with its ring
 * (web `arcStartLabelLayout`). Arcs starting near 3 / 9 o'clock rotate the
 * text upright along the start edge.
 */
export function arcStartLabelLayout(
  startAngle: number,
  endAngle: number,
  offset: number
) {
  const direction = endAngle >= startAngle ? 1 : -1;
  const tx = Math.cos(startAngle) * direction;
  const ty = Math.sin(startAngle) * direction;
  const vertical = Math.abs(tx) <= 0.3;
  let anchor: ArcTextAnchor = "middle";
  if (vertical) {
    anchor = ty < 0 ? "end" : "start";
  } else if (tx > 0.3) {
    anchor = "end";
  } else if (tx < -0.3) {
    anchor = "start";
  }
  return {
    anchor,
    vertical,
    position(radius: number) {
      const p = polarToCartesian(startAngle, radius);
      return { x: p.x - tx * offset, y: p.y - ty * offset };
    },
  };
}

/**
 * Centre for upright text of `width` × `height` outside a circle of
 * `radius` at `angle`, `gap` px clear of it.
 */
export function outsideArcLabelPoint(
  angle: number,
  radius: number,
  gap: number,
  width: number,
  height: number
) {
  const extent =
    Math.abs(Math.sin(angle)) * (width / 2) +
    Math.abs(Math.cos(angle)) * (height / 2);
  return polarToCartesian(angle, radius + gap + extent);
}

/**
 * Index of the ring under (x, y) relative to the centre, or -1. Hit bands
 * are static and reach half the ring gap each side (web `getRingHitRadii`),
 * so neighbouring rings share an edge.
 */
export function ringIndexAt(
  x: number,
  y: number,
  count: number,
  baseInnerRadius: number,
  strokeWidth: number,
  ringGap: number,
  startAngle: number,
  endAngle: number
): number {
  "worklet";
  const r = Math.sqrt(x * x + y * y);
  const pitch = strokeWidth + ringGap;
  const i = Math.floor((r - baseInnerRadius + ringGap / 2) / pitch);
  if (i < 0 || i >= count) {
    return -1;
  }
  if (Math.abs(endAngle - startAngle) >= TAU - 1e-6) {
    return i;
  }
  // Partial arcs: only the swept part of the track is a target.
  let a = Math.atan2(x, -y);
  const lo = Math.min(startAngle, endAngle);
  const hi = Math.max(startAngle, endAngle);
  while (a < lo) {
    a += TAU;
  }
  while (a > lo + TAU) {
    a -= TAU;
  }
  return a <= hi ? i : -1;
}
