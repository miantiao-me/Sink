export interface KeyedPoint {
  /** Time (ms). */
  key: number;
  x: number;
  y: number;
  /** Second y: area baseline or band upper edge. */
  y0?: number;
  /** Raw value(s), so a point can be re-projected with other scales. */
  v: number;
  v0?: number;
}

/** Re-project a point with one set of scales. */
export type Projector = (p: KeyedPoint) => KeyedPoint;

export interface SeriesPoints {
  points: KeyedPoint[];
  project: Projector;
}

export function unionMorph(
  prev: SeriesPoints,
  next: SeriesPoints
): { from: KeyedPoint[]; to: KeyedPoint[] } {
  const prevBy = new Map(prev.points.map((p) => [p.key, p]));
  const nextBy = new Map(next.points.map((p) => [p.key, p]));
  const keys = [...new Set([...prevBy.keys(), ...nextBy.keys()])].sort(
    (a, b) => a - b
  );
  const from: KeyedPoint[] = [];
  const to: KeyedPoint[] = [];
  for (const key of keys) {
    const old = prevBy.get(key);
    const now = nextBy.get(key);
    if (old && now) {
      from.push(old);
      to.push(now);
    } else if (now) {
      from.push(prev.project(now));
      to.push(now);
    } else if (old) {
      from.push(old);
      to.push(next.project(old));
    }
  }
  return { from, to };
}
