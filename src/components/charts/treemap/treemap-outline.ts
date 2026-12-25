/**
 * Smooth outline around a set of circles, made only of arcs.
 *
 * It is the morphological closing of the padded circles: grow them by
 * `smooth`, take the outline of the union, shrink back. On a circle that gives
 * an arc of `r + pad`, and where two grown circles cross it gives a concave
 * arc of radius `smooth`, tangent to both neighbours.
 */
import { at, circlePath, type Point } from "./treemap-geometry";

export interface Circle extends Point {
  r: number;
}

export interface Contour {
  path: string;
  /** Outline sampled finely enough to morph. */
  outline: Point[];
  /** Input indexes of the circles that touch the outline. */
  outer: number[];
}

interface Arc {
  circle: number;
  from: number;
  to: number;
}

const TAU = Math.PI * 2;
const SAMPLE = Math.PI / 24;

const onCircle = (x: number, y: number, r: number, angle: number): Point => ({
  x: x + r * Math.cos(angle),
  y: y + r * Math.sin(angle),
});

/** Angular ranges of circle `i` that no other circle covers. */
function exposedArcs(circles: readonly Circle[], i: number): Arc[] {
  const circle = at(circles, i);
  const covered: [number, number][] = [];
  for (let j = 0; j < circles.length; j++) {
    if (j === i) {
      continue;
    }
    const other = at(circles, j);
    const d = Math.hypot(other.x - circle.x, other.y - circle.y);
    if (d >= circle.r + other.r || d <= circle.r - other.r) {
      continue;
    }
    if (d <= other.r - circle.r) {
      return [];
    }
    const cosine = (d * d + circle.r ** 2 - other.r ** 2) / (2 * d * circle.r);
    const half = Math.acos(Math.min(1, Math.max(-1, cosine)));
    const middle = Math.atan2(other.y - circle.y, other.x - circle.x);
    const start = (((middle - half) % TAU) + TAU) % TAU;
    const end = start + half * 2;
    if (end > TAU) {
      covered.push([start, TAU], [0, end - TAU]);
    } else {
      covered.push([start, end]);
    }
  }
  if (covered.length === 0) {
    return [{ circle: i, from: 0, to: TAU }];
  }
  covered.sort((a, b) => a[0] - b[0]);
  const arcs: Arc[] = [];
  let cursor = 0;
  for (const [start, end] of covered) {
    if (start > cursor + 1e-9) {
      arcs.push({ circle: i, from: cursor, to: start });
    }
    cursor = Math.max(cursor, end);
  }
  if (cursor < TAU - 1e-9) {
    arcs.push({ circle: i, from: cursor, to: TAU });
  }
  // An arc running through angle 0 was cut in two: join it again.
  const first = arcs[0];
  const last = arcs.at(-1);
  if (first && last && first !== last && first.from === 0 && last.to === TAU) {
    arcs.pop();
    arcs[0] = { circle: i, from: last.from - TAU, to: first.to };
  }
  return arcs;
}

/** Follows arcs from crossing to crossing into closed loops. */
function chainArcs(circles: readonly Circle[], arcs: Arc[]): Arc[][] {
  const start = (arc: Arc) => {
    const { x, y, r } = at(circles, arc.circle);
    return onCircle(x, y, r, arc.from);
  };
  const end = (arc: Arc) => {
    const { x, y, r } = at(circles, arc.circle);
    return onCircle(x, y, r, arc.to);
  };
  const open = new Set(arcs);
  const loops: Arc[][] = [];
  for (const first of arcs) {
    if (!open.delete(first)) {
      continue;
    }
    const loop = [first];
    const home = start(first);
    let tip = end(first);
    for (;;) {
      let next: Arc | null = null;
      let best = Math.hypot(tip.x - home.x, tip.y - home.y);
      for (const arc of open) {
        const p = start(arc);
        const distance = Math.hypot(tip.x - p.x, tip.y - p.y);
        if (distance < best) {
          best = distance;
          next = arc;
        }
      }
      if (!next) {
        break;
      }
      open.delete(next);
      loop.push(next);
      tip = end(next);
    }
    loops.push(loop);
  }
  return loops;
}

function loopArea(circles: readonly Circle[], loop: Arc[]): number {
  let twice = 0;
  const points = loop.flatMap((arc) => {
    const { x, y, r } = at(circles, arc.circle);
    const count = 4;
    return Array.from({ length: count }, (_, i) =>
      onCircle(x, y, r, arc.from + ((arc.to - arc.from) * i) / count)
    );
  });
  for (let i = 0; i < points.length; i++) {
    const a = at(points, i);
    const b = at(points, (i + 1) % points.length);
    twice += a.x * b.y - b.x * a.y;
  }
  return twice / 2;
}

const round = (value: number) => Math.round(value * 100) / 100;

const signedTurn = (from: number, to: number) => {
  const turn = (((to - from) % TAU) + TAU) % TAU;
  return turn > Math.PI ? turn - TAU : turn;
};

/**
 * `circles[i].r` is grown by `pads[i]` before the outline is taken, so one
 * call can wrap leaves from different depths at different distances.
 */
export function contourAround(
  circles: readonly Circle[],
  pads: readonly number[],
  smooth: number
): Contour {
  const grown = circles.map((circle, i) => ({
    ...circle,
    r: circle.r + at(pads, i) + smooth,
  }));
  const arcs = grown.flatMap((_, i) => exposedArcs(grown, i));
  const loops = chainArcs(grown, arcs);
  let loop: Arc[] = [];
  let largest = Number.NEGATIVE_INFINITY;
  for (const candidate of loops) {
    const area = loopArea(grown, candidate);
    if (area > largest) {
      largest = area;
      loop = candidate;
    }
  }
  const outer = [...new Set(loop.map((arc) => arc.circle))];
  const outline: Point[] = [];
  const only = loop.length === 1 ? loop[0] : undefined;
  if (only && only.to - only.from >= TAU - 1e-9) {
    const { x, y, r } = at(grown, only.circle);
    for (let angle = 0; angle < TAU - 1e-6; angle += SAMPLE) {
      outline.push(onCircle(x, y, r - smooth, angle));
    }
    return { path: circlePath(x, y, r - smooth), outline, outer };
  }
  let path = "";
  for (let i = 0; i < loop.length; i++) {
    const arc = at(loop, i);
    const { x, y, r } = at(grown, arc.circle);
    const inner = r - smooth;
    const turn = arc.to - arc.from;
    const start = onCircle(x, y, inner, arc.from);
    const end = onCircle(x, y, inner, arc.to);
    if (!path) {
      path = `M${round(start.x)} ${round(start.y)}`;
    }
    path += `A${round(inner)} ${round(inner)} 0 ${turn > Math.PI ? 1 : 0} 1 ${round(end.x)} ${round(end.y)}`;
    const steps = Math.max(1, Math.ceil(turn / SAMPLE));
    for (let k = 0; k <= steps; k++) {
      outline.push(onCircle(x, y, inner, arc.from + (turn * k) / steps));
    }
    // The hollow between this circle and the next one.
    const crossing = onCircle(x, y, r, arc.to);
    const following = at(loop, (i + 1) % loop.length);
    const other = at(grown, following.circle);
    const next = onCircle(other.x, other.y, other.r - smooth, following.from);
    path += `A${round(smooth)} ${round(smooth)} 0 0 0 ${round(next.x)} ${round(next.y)}`;
    const angle = Math.atan2(end.y - crossing.y, end.x - crossing.x);
    const sweep = signedTurn(
      angle,
      Math.atan2(next.y - crossing.y, next.x - crossing.x)
    );
    const hollowSteps = Math.max(1, Math.ceil(Math.abs(sweep) / SAMPLE));
    for (let k = 1; k < hollowSteps; k++) {
      outline.push(
        onCircle(
          crossing.x,
          crossing.y,
          smooth,
          angle + (sweep * k) / hollowSteps
        )
      );
    }
  }
  return { path: `${path}Z`, outline, outer };
}
