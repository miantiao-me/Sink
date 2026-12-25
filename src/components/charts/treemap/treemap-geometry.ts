/**
 * Convex polygon maths for the treemap layouts. No dependencies, no DOM.
 *
 * Polygons are point lists in positive shoelace order (clockwise on a y-down
 * screen), so the outward normal of an edge (dx, dy) is (dy, -dx).
 */

export interface Point {
  x: number;
  y: number;
}

export type Polygon = Point[];

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * A convex shape stored as a polygon grown by a radius: `core ⊕ disc(r)`.
 * A rounded cell is an inset polygon plus its corner radius, a circle is one
 * point plus its radius. Both parts interpolate linearly, so every layout can
 * morph into every other without resampling its outline.
 */
export interface Shape {
  core: Polygon;
  r: number;
}

const EPSILON = 1e-9;
const TAU = Math.PI * 2;

/** Index access for loops whose bounds are known to be valid. */
export function at<T>(list: readonly T[], index: number): T {
  return list[index] as T;
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const clamp = (value: number, min: number, max: number) =>
  Math.min(max, Math.max(min, value));

export function rectPolygon({ x, y, width, height }: Bounds): Polygon {
  return [
    { x, y },
    { x: x + width, y },
    { x: x + width, y: y + height },
    { x, y: y + height },
  ];
}

export function polygonArea(polygon: Polygon): number {
  let twice = 0;
  for (let i = 0; i < polygon.length; i++) {
    const a = at(polygon, i);
    const b = at(polygon, (i + 1) % polygon.length);
    twice += a.x * b.y - b.x * a.y;
  }
  return twice / 2;
}

export function polygonCentroid(polygon: Polygon): Point {
  const origin = at(polygon, 0);
  let twice = 0;
  let cx = 0;
  let cy = 0;
  // Relative to the first vertex: keeps precision for tiny, far-away cells.
  for (let i = 1; i + 1 < polygon.length; i++) {
    const ax = at(polygon, i).x - origin.x;
    const ay = at(polygon, i).y - origin.y;
    const bx = at(polygon, i + 1).x - origin.x;
    const by = at(polygon, i + 1).y - origin.y;
    const cross = ax * by - bx * ay;
    twice += cross;
    cx += (ax + bx) * cross;
    cy += (ay + by) * cross;
  }
  if (Math.abs(twice) < EPSILON) {
    const n = polygon.length;
    return {
      x: polygon.reduce((sum, p) => sum + p.x, 0) / n,
      y: polygon.reduce((sum, p) => sum + p.y, 0) / n,
    };
  }
  return { x: origin.x + cx / (3 * twice), y: origin.y + cy / (3 * twice) };
}

export function polygonBounds(polygon: readonly Point[]): Bounds {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const p of polygon) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

/** The part of a convex polygon where `nx·x + ny·y <= limit`. */
export function clipHalfPlane(
  polygon: Polygon,
  nx: number,
  ny: number,
  limit: number
): Polygon {
  const n = polygon.length;
  let outside = 0;
  for (const p of polygon) {
    if (nx * p.x + ny * p.y > limit + EPSILON) {
      outside++;
    }
  }
  if (outside === 0) {
    return polygon;
  }
  if (outside === n) {
    return [];
  }
  const result: Polygon = [];
  for (let i = 0; i < n; i++) {
    const a = at(polygon, i);
    const b = at(polygon, (i + 1) % n);
    const da = nx * a.x + ny * a.y - limit;
    const db = nx * b.x + ny * b.y - limit;
    if (da <= EPSILON) {
      result.push(a);
    }
    if ((da < -EPSILON && db > EPSILON) || (da > EPSILON && db < -EPSILON)) {
      const t = da / (da - db);
      result.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
    }
  }
  return result.length >= 3 ? result : [];
}

/** Visits each edge's outward unit normal and its offset `n · p`. */
function forEachEdge(
  polygon: Polygon,
  visit: (nx: number, ny: number, offset: number) => void
) {
  for (let i = 0; i < polygon.length; i++) {
    const a = at(polygon, i);
    const b = at(polygon, (i + 1) % polygon.length);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    if (length > EPSILON) {
      const nx = (b.y - a.y) / length;
      const ny = (a.x - b.x) / length;
      visit(nx, ny, nx * a.x + ny * a.y);
    }
  }
}

/**
 * Moves every edge inward by `distance`, plus the half-extent of an optional
 * box. With a box, the result is every centre at which that box fits inside.
 */
export function insetPolygon(
  polygon: Polygon,
  distance: number,
  box?: { width: number; height: number }
): Polygon {
  let result = polygon;
  const halfWidth = (box?.width ?? 0) / 2;
  const halfHeight = (box?.height ?? 0) / 2;
  forEachEdge(polygon, (nx, ny, offset) => {
    if (result.length > 0) {
      const support = Math.abs(nx) * halfWidth + Math.abs(ny) * halfHeight;
      result = clipHalfPlane(result, nx, ny, offset - distance - support);
    }
  });
  return result;
}

const DEPTH_STEPS = 16;

/**
 * How far a polygon can be inset before nothing is left (its inradius, or the
 * slack around a box), and the middle of what remains there: the pole of
 * inaccessibility, exact for convex cells.
 */
export function deepestPoint(
  polygon: Polygon,
  box?: { width: number; height: number }
): { point: Point; distance: number } | null {
  let best = insetPolygon(polygon, 0, box);
  if (best.length === 0) {
    return null;
  }
  const { width, height } = polygonBounds(polygon);
  let low = 0;
  let high = Math.min(width, height) / 2;
  for (let i = 0; i < DEPTH_STEPS; i++) {
    const middle = (low + high) / 2;
    const candidate = insetPolygon(polygon, middle, box);
    if (candidate.length === 0) {
      high = middle;
    } else {
      low = middle;
      best = candidate;
    }
  }
  return { point: polygonCentroid(best), distance: low };
}

/** Signed distance from the closest edge: positive inside. */
export function distanceInside(polygon: Polygon, point: Point): number {
  let distance = Number.POSITIVE_INFINITY;
  forEachEdge(polygon, (nx, ny, offset) => {
    distance = Math.min(distance, offset - nx * point.x - ny * point.y);
  });
  return distance;
}

/** Whether a shape covers a point. */
export function shapeContains({ core, r }: Shape, point: Point): boolean {
  if (core.length > 2 && distanceInside(core, point) >= 0) {
    return true;
  }
  return core.some((a, i) => {
    const b = at(core, (i + 1) % core.length);
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const length = dx * dx + dy * dy;
    const along = (point.x - a.x) * dx + (point.y - a.y) * dy;
    const t = length > 0 ? clamp(along / length, 0, 1) : 0;
    return Math.hypot(a.x + dx * t - point.x, a.y + dy * t - point.y) <= r;
  });
}

export function isConvex(polygon: Polygon, tolerance = 1e-6): boolean {
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const a = at(polygon, i);
    const b = at(polygon, (i + 1) % n);
    const c = at(polygon, (i + 2) % n);
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    if (cross < -tolerance) {
      return false;
    }
  }
  return true;
}

/** A cell drawn with half the gap taken off each side and rounded corners. */
export function roundedCell(
  cell: Polygon,
  gap: number,
  radius: number
): { shape: Shape; inradius: number } {
  const depth = deepestPoint(cell)?.distance ?? 0;
  // Small cells give up gap and radius before they give up being visible.
  const margin = Math.min(gap / 2, depth * 0.4);
  const inradius = depth - margin;
  const r = Math.min(radius, inradius * 0.92);
  const core = insetPolygon(cell, margin + r);
  if (core.length === 0) {
    return { shape: { core: [polygonCentroid(cell)], r: inradius }, inradius };
  }
  return { shape: { core, r }, inradius };
}

const ARC_STEP = Math.PI / 12;

/** Outline of a shape as points; arcs are sampled on the curve. */
export function shapeToPolygon({ core, r }: Shape, step = ARC_STEP): Polygon {
  if (core.length === 1) {
    const { x, y } = at(core, 0);
    const count = Math.ceil(TAU / step);
    return Array.from({ length: count }, (_, i) => ({
      x: x + r * Math.cos((i / count) * TAU),
      y: y + r * Math.sin((i / count) * TAU),
    }));
  }
  const points: Polygon = [];
  forEachCorner(core, (vertex, from, turn) => {
    const count = Math.max(1, Math.ceil(turn / step));
    for (let i = 0; i <= count; i++) {
      const angle = from + (turn * i) / count;
      points.push({
        x: vertex.x + r * Math.cos(angle),
        y: vertex.y + r * Math.sin(angle),
      });
    }
  });
  return points;
}

/** Visits each vertex with the normal angle it starts from and how far it turns. */
function forEachCorner(
  core: Polygon,
  visit: (vertex: Point, from: number, turn: number) => void
) {
  const edges: { vertex: Point; angle: number }[] = [];
  for (let i = 0; i < core.length; i++) {
    const a = at(core, i);
    const b = at(core, (i + 1) % core.length);
    if (Math.abs(b.x - a.x) + Math.abs(b.y - a.y) > 1e-4) {
      edges.push({ vertex: a, angle: Math.atan2(a.x - b.x, b.y - a.y) });
    }
  }
  for (let i = 0; i < edges.length; i++) {
    const previous = at(edges, (i + edges.length - 1) % edges.length);
    const edge = at(edges, i);
    const turn = (((edge.angle - previous.angle) % TAU) + TAU) % TAU;
    // Rounding noise on a straight edge can read as almost a full turn.
    visit(edge.vertex, previous.angle, turn > Math.PI * 1.5 ? 0 : turn);
  }
}

const round = (value: number) => Math.round(value * 100) / 100;

export function circlePath(x: number, y: number, r: number): string {
  const d = round(r * 2);
  const radius = round(r);
  return `M${round(x - r)} ${round(y)}a${radius} ${radius} 0 1 1 ${d} 0a${radius} ${radius} 0 1 1 ${-d} 0Z`;
}

/** SVG path of a shape, with real arcs at the corners. */
export function shapePath({ core, r }: Shape): string {
  if (core.length === 0) {
    return "";
  }
  if (core.length === 1) {
    return r > 0 ? circlePath(at(core, 0).x, at(core, 0).y, r) : "";
  }
  let path = "";
  const radius = round(r);
  forEachCorner(core, (vertex, from, turn) => {
    const to = from + turn;
    path += `${path ? "L" : "M"}${round(vertex.x + r * Math.cos(from))} ${round(vertex.y + r * Math.sin(from))}`;
    if (r > 0.05 && turn > 0.01) {
      path += `A${radius} ${radius} 0 0 1 ${round(vertex.x + r * Math.cos(to))} ${round(vertex.y + r * Math.sin(to))}`;
    }
  });
  return path ? `${path}Z` : "";
}

/** Vertices of two convex polygons matched up for a Minkowski morph. */
export interface ConvexPair {
  from: Point[];
  to: Point[];
}

function edgesFromTop(polygon: Polygon): { start: number; angles: number[] } {
  const n = polygon.length;
  let start = 0;
  for (let i = 1; i < n; i++) {
    const p = at(polygon, i);
    const best = at(polygon, start);
    if (p.y < best.y - EPSILON || (p.y < best.y + EPSILON && p.x < best.x)) {
      start = i;
    }
  }
  const angles: number[] = [];
  for (let i = 0; i < n && n > 1; i++) {
    const a = at(polygon, (start + i) % n);
    const b = at(polygon, (start + i + 1) % n);
    const angle = (Math.atan2(b.y - a.y, b.x - a.x) + TAU) % TAU;
    const previous = angles.at(-1) ?? 0;
    // Edges turn one way only; anything else is noise on a near-zero edge.
    const wrapped = i === 0 && angle > Math.PI ? 0 : angle;
    angles.push(Math.max(previous, wrapped));
  }
  return { start, angles };
}

/**
 * Pairs two convex polygons by edge direction. Interpolating the pairs gives
 * the Minkowski blend `(1-t)A ⊕ tB`: edges of A shrink while edges of B grow,
 * the shape is convex at every t, and a box that fits both ends fits all the
 * way through. Labels rely on that last part.
 */
export function pairConvex(a: Polygon, b: Polygon): ConvexPair {
  const edgesA = edgesFromTop(a);
  const edgesB = edgesFromTop(b);
  const from: Point[] = [];
  const to: Point[] = [];
  let i = 0;
  let j = 0;
  const total = edgesA.angles.length + edgesB.angles.length;
  for (let guard = 0; guard <= total; guard++) {
    from.push(at(a, (edgesA.start + i) % a.length));
    to.push(at(b, (edgesB.start + j) % b.length));
    if (i >= edgesA.angles.length && j >= edgesB.angles.length) {
      break;
    }
    const angleA = edgesA.angles[i] ?? Number.POSITIVE_INFINITY;
    const angleB = edgesB.angles[j] ?? Number.POSITIVE_INFINITY;
    if (angleA <= angleB + 1e-7) {
      i++;
    }
    if (angleB <= angleA + 1e-7) {
      j++;
    }
  }
  if (from.length > 1) {
    from.pop();
    to.pop();
  }
  return { from, to };
}

export function interpolatePair({ from, to }: ConvexPair, t: number): Polygon {
  const points: Polygon = [];
  for (let i = 0; i < from.length; i++) {
    const a = at(from, i);
    const b = at(to, i);
    const x = lerp(a.x, b.x, t);
    const y = lerp(a.y, b.y, t);
    const last = points.at(-1);
    if (!last || Math.abs(last.x - x) + Math.abs(last.y - y) > 1e-3) {
      points.push({ x, y });
    }
  }
  return points;
}

/** Evenly spaced points along a closed outline, starting at its highest point. */
export function resampleOutline(outline: readonly Point[], count: number) {
  const n = outline.length;
  let start = 0;
  const lengths: number[] = [];
  let total = 0;
  for (let i = 0; i < n; i++) {
    const a = at(outline, i);
    const b = at(outline, (i + 1) % n);
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    lengths.push(length);
    total += length;
    if (a.y < at(outline, start).y - 0.01) {
      start = i;
    }
  }
  const points: Point[] = [];
  let edge = 0;
  let walked = 0;
  for (let i = 0; i < count; i++) {
    const target = (i / count) * total;
    let length = at(lengths, (start + edge) % n);
    while (walked + length < target && edge < n - 1) {
      walked += length;
      edge++;
      length = at(lengths, (start + edge) % n);
    }
    const a = at(outline, (start + edge) % n);
    const b = at(outline, (start + edge + 1) % n);
    const t = length > 0 ? clamp((target - walked) / length, 0, 1) : 0;
    points.push({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t) });
  }
  return points;
}

/** Uniform zoom: `p → p * scale + (x, y)`. */
export interface Zoom {
  scale: number;
  x: number;
  y: number;
}

export function zoomPoint({ x, y }: Point, zoom: Zoom): Point {
  return { x: x * zoom.scale + zoom.x, y: y * zoom.scale + zoom.y };
}

export function zoomShape(shape: Shape, zoom: Zoom): Shape {
  return {
    core: shape.core.map((p) => zoomPoint(p, zoom)),
    r: shape.r * zoom.scale,
  };
}
