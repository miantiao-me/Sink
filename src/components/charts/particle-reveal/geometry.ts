import { TAU } from "../arc-geometry";

/**
 * How far along the arc `start → end` a point sits (0–1), measured from the
 * centre. Angles are the charts' own: radians, 0 at 12 o'clock, clockwise.
 * Points just outside the arc (rounded caps, padding) snap to the nearer end.
 */
export function arcProgressAt(
  x: number,
  y: number,
  startAngle: number,
  endAngle: number
): number {
  const span = Math.abs(endAngle - startAngle);
  if (span <= 0) {
    return 0;
  }
  const direction = endAngle >= startAngle ? 1 : -1;
  const angle = Math.atan2(x, -y);
  const along = ((((angle - startAngle) * direction) % TAU) + TAU) % TAU;
  if (along <= span) {
    return along / span;
  }
  return along - span < TAU - along ? 1 : 0;
}
