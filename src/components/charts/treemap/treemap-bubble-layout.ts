/**
 * Bubble treemap (after Görtler, Schulz, Weiskopf and Deussen): leaves are
 * circles with area proportional to value, packed without overlap, and every
 * group is a smooth contour hugging its children.
 *
 * Clusters are rigid. Each one slides in from many directions at a few
 * rotations and stays where the whole cluster ends up tightest.
 */

import { at, type Bounds, type Point } from "./treemap-geometry";
import type { Hierarchy, TreemapItem } from "./treemap-hierarchy";
import { type Circle, type Contour, contourAround } from "./treemap-outline";

export interface BubbleOptions {
  /** Space between circles, and between contours. */
  gap: number;
  /** Space between a contour and what is inside it. */
  padding: number;
  /** Radius of the hollows in a contour. */
  smooth: number;
  levels: number;
}

export interface BubbleLayout {
  circles: Map<number, Circle>;
  contours: Map<number, Contour>;
  leaves: number[];
}

/** A circle on its way to a final position, with what surrounds it. */
interface Body extends Circle {
  index: number;
  depth: number;
}

interface Cluster {
  bodies: Body[];
  /** Bodies on the cluster's outline: the only ones that can collide. */
  hull: Circle[];
  area: number;
}

const DIRECTIONS = 32;
const ROTATIONS = 8;
const TAU = Math.PI * 2;

/** How far out a point is when the target shape is `aspect` times as wide as tall. */
const reach = (x: number, y: number, r: number, aspect: number) =>
  Math.sqrt((x * x) / aspect + y * y * aspect) + r;

/** Position of a circle tangent to two others, on the given side. */
function tangentTo(a: Circle, b: Circle, r: number, side: 1 | -1) {
  const da = a.r + r;
  const db = b.r + r;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const d = Math.hypot(dx, dy);
  if (d > da + db || d < 1e-9) {
    return null;
  }
  const along = (d * d + da * da - db * db) / (2 * d);
  const height = Math.sqrt(Math.max(0, da * da - along * along)) * side;
  return {
    x: a.x + (dx * along - dy * height) / d,
    y: a.y + (dy * along + dx * height) / d,
  };
}

/** The free pocket between two placed circles that is closest to the centre. */
function bestPocket(placed: readonly Circle[], r: number, aspect: number) {
  let best: Point | null = null;
  let bestScore = Number.POSITIVE_INFINITY;
  const isFree = (spot: Point) =>
    placed.every(
      (c) => Math.hypot(c.x - spot.x, c.y - spot.y) > c.r + r - 1e-6
    );
  const consider = (spot: Point | null) => {
    if (!spot) {
      return;
    }
    const score = reach(spot.x, spot.y, r, aspect);
    if (score < bestScore - 1e-6 && isFree(spot)) {
      best = spot;
      bestScore = score;
    }
  };
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      consider(tangentTo(at(placed, i), at(placed, j), r, 1));
      consider(tangentTo(at(placed, i), at(placed, j), r, -1));
    }
  }
  return best as Point | null;
}

/** Packs circles one by one, each into the pocket closest to the centre. */
function packCircles(radii: number[], aspect: number): Circle[] {
  const placed: Circle[] = [];
  for (const r of radii) {
    const first = placed[0];
    if (!first) {
      placed.push({ x: 0, y: 0, r });
    } else if (placed.length === 1) {
      // Lie along the long side of the target shape.
      const offset = first.r + r;
      placed.push(
        aspect >= 1 ? { x: offset, y: 0, r } : { x: 0, y: offset, r }
      );
    } else {
      const pocket = bestPocket(placed, r, aspect) ?? { x: 0, y: 0 };
      placed.push({ ...pocket, r });
    }
    recentre(placed);
  }
  return placed;
}

/** Moves the area-weighted centre to the origin. */
function recentre(circles: Circle[]) {
  let total = 0;
  let cx = 0;
  let cy = 0;
  for (const { x, y, r } of circles) {
    total += r * r;
    cx += x * r * r;
    cy += y * r * r;
  }
  for (const circle of circles) {
    circle.x -= cx / total;
    circle.y -= cy / total;
  }
}

/** Circles as flat numbers: the slide search reads them millions of times. */
interface CircleList {
  count: number;
  xs: Float64Array;
  ys: Float64Array;
  rs: Float64Array;
}

function listOf(circles: readonly Circle[]): CircleList {
  return {
    count: circles.length,
    xs: Float64Array.from(circles, (c) => c.x),
    ys: Float64Array.from(circles, (c) => c.y),
    rs: Float64Array.from(circles, (c) => c.r),
  };
}

/**
 * Smallest travel along (ux, uy), from an offset of (ox, oy), at which nothing
 * in `moving` hits `fixed`.
 */
function slideDistance(
  fixed: CircleList,
  moving: CircleList,
  ox: number,
  oy: number,
  ux: number,
  uy: number,
  /** Called as the travel grows; returning true gives up on the direction. */
  hopeless: (travel: number) => boolean
): number {
  let travel = 0;
  let checked = 0;
  for (let i = 0; i < fixed.count; i++) {
    if (travel > checked) {
      checked = travel;
      if (hopeless(travel)) {
        return Number.POSITIVE_INFINITY;
      }
    }
    const fx = (fixed.xs[i] as number) - ox;
    const fy = (fixed.ys[i] as number) - oy;
    const fr = fixed.rs[i] as number;
    for (let j = 0; j < moving.count; j++) {
      const dx = (moving.xs[j] as number) - fx;
      const dy = (moving.ys[j] as number) - fy;
      const reachSum = fr + (moving.rs[j] as number);
      const across = dx * uy - dy * ux;
      const root = reachSum * reachSum - across * across;
      if (root > 0) {
        const needed = Math.sqrt(root) - dx * ux - dy * uy;
        if (needed > travel) {
          travel = needed;
        }
      }
    }
  }
  return travel;
}

const rotated = <T extends Point>(points: readonly T[], angle: number): T[] => {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return points.map((p) => ({
    ...p,
    x: p.x * cos - p.y * sin,
    y: p.x * sin + p.y * cos,
  }));
};

interface Placement {
  angle: number;
  x: number;
  y: number;
}

interface Extent {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function extentOf(circles: readonly Circle[]): Extent {
  const extent = {
    x0: Number.POSITIVE_INFINITY,
    y0: Number.POSITIVE_INFINITY,
    x1: Number.NEGATIVE_INFINITY,
    y1: Number.NEGATIVE_INFINITY,
  };
  for (const { x, y, r } of circles) {
    extent.x0 = Math.min(extent.x0, x - r);
    extent.y0 = Math.min(extent.y0, y - r);
    extent.x1 = Math.max(extent.x1, x + r);
    extent.y1 = Math.max(extent.y1, y + r);
  }
  return extent;
}

/**
 * Size of the frame needed to hold two extents, one of them shifted. What the
 * frame does not decide goes to the spot closest to the middle.
 */
function frameScore(
  fixed: Extent,
  moving: Extent,
  dx: number,
  dy: number,
  aspect: number
): number {
  const x0 = Math.min(fixed.x0, moving.x0 + dx);
  const x1 = Math.max(fixed.x1, moving.x1 + dx);
  const y0 = Math.min(fixed.y0, moving.y0 + dy);
  const y1 = Math.max(fixed.y1, moving.y1 + dy);
  const width = (x1 - x0) / Math.sqrt(aspect);
  const height = (y1 - y0) * Math.sqrt(aspect);
  const offX = (moving.x0 + moving.x1) / 2 + dx - (x0 + x1) / 2;
  const offY = (moving.y0 + moving.y1) / 2 + dy - (y0 + y1) / 2;
  return (
    Math.max(width, height) +
    Math.min(width, height) * 0.12 +
    Math.hypot(offX, offY) * 0.12
  );
}

/** Spots a cluster slides towards: the middle, and both sides of it. */
function slideTargets(extent: Extent, centre: Point): Point[] {
  const width = extent.x1 - extent.x0;
  const height = extent.y1 - extent.y0;
  const wide = width >= height;
  const step = (wide ? width : height) * 0.28;
  return [
    centre,
    { x: centre.x + (wide ? step : 0), y: centre.y + (wide ? 0 : step) },
    { x: centre.x - (wide ? step : 0), y: centre.y - (wide ? 0 : step) },
  ];
}

/** Best spot for a cluster centred on the origin, given everything else. */
function bestPlacement(
  fixed: readonly Circle[],
  hull: readonly Circle[],
  centre: Point,
  aspect: number
): { placement: Placement; score: number } {
  if (fixed.length === 0) {
    return { placement: { angle: 0, x: 0, y: 0 }, score: 0 };
  }
  const around = extentOf(fixed);
  // Big circles first: they settle how far a slide has to go.
  const obstacles = listOf([...fixed].sort((a, b) => b.r - a.r));
  let placement: Placement = { angle: 0, x: 0, y: 0 };
  let best = Number.POSITIVE_INFINITY;
  const targets = slideTargets(around, centre);
  const rotations = hull.length > 1 ? ROTATIONS : 1;
  for (let turn = 0; turn < rotations; turn++) {
    const angle = (turn / rotations) * TAU;
    const local = rotated(hull, angle);
    const moving = listOf(local);
    const own = extentOf(local);
    for (const target of targets) {
      const extent = {
        x0: own.x0 + target.x,
        y0: own.y0 + target.y,
        x1: own.x1 + target.x,
        y1: own.y1 + target.y,
      };
      for (let i = 0; i < DIRECTIONS; i++) {
        const ux = Math.cos((i / DIRECTIONS) * TAU);
        const uy = Math.sin((i / DIRECTIONS) * TAU);
        const scoreAt = (travel: number) =>
          frameScore(around, extent, ux * travel, uy * travel, aspect);
        const travel = slideDistance(
          obstacles,
          moving,
          target.x,
          target.y,
          ux,
          uy,
          (reached) => scoreAt(reached) >= best
        );
        const score =
          travel === Number.POSITIVE_INFINITY ? travel : scoreAt(travel);
        if (score < best - 1e-6) {
          best = score;
          placement = {
            angle,
            x: target.x + ux * travel,
            y: target.y + uy * travel,
          };
        }
      }
    }
  }
  return { placement, score: best };
}

function centreOf(clusters: readonly Cluster[]): Point {
  let total = 0;
  let x = 0;
  let y = 0;
  for (const cluster of clusters) {
    for (const body of cluster.hull) {
      const weight = body.r * body.r;
      total += weight;
      x += body.x * weight;
      y += body.y * weight;
    }
  }
  return total > 0 ? { x: x / total, y: y / total } : { x: 0, y: 0 };
}

function moveCluster(cluster: Cluster, { angle, x, y }: Placement): Cluster {
  const shift = <T extends Point>(points: T[]) =>
    rotated(points, angle).map((p) => ({ ...p, x: p.x + x, y: p.y + y }));
  return {
    ...cluster,
    bodies: shift(cluster.bodies),
    hull: shift(cluster.hull),
  };
}

const PASSES = 3;

function packClusters(clusters: Cluster[], aspect: number): Cluster[] {
  const order = [...clusters].sort((a, b) => b.area - a.area);
  const placed: Cluster[] = [];
  for (const cluster of order) {
    const own = centreOf([cluster]);
    const local = moveCluster(cluster, { angle: 0, x: -own.x, y: -own.y });
    const fixed = placed.flatMap((other) => other.hull);
    const { placement } = bestPlacement(
      fixed,
      local.hull,
      centreOf(placed),
      aspect
    );
    placed.push(moveCluster(local, placement));
  }
  // Lift each cluster out; it only moves if the whole picture gets tighter.
  for (let pass = 0; pass < PASSES && placed.length > 2; pass++) {
    let moved = false;
    for (let i = placed.length - 1; i >= 0; i--) {
      const current = at(placed, i);
      const others = placed.filter((_, j) => j !== i);
      const fixed = others.flatMap((other) => other.hull);
      const own = centreOf([current]);
      const local = moveCluster(current, { angle: 0, x: -own.x, y: -own.y });
      const { placement, score } = bestPlacement(
        fixed,
        local.hull,
        centreOf(others),
        aspect
      );
      const before = frameScore(
        extentOf(fixed),
        extentOf(current.hull),
        0,
        0,
        aspect
      );
      if (score < before * 0.998) {
        placed[i] = moveCluster(local, placement);
        moved = true;
      }
    }
    if (!moved) {
      break;
    }
  }
  return placed;
}

interface Packing {
  hierarchy: Hierarchy;
  options: BubbleOptions;
  floor: number;
  unit: number;
}

const isLeaf = (node: TreemapItem, floor: number) =>
  node.height === 0 || node.depth >= floor;

/** Distance from a leaf's circle to the contour of an ancestor. */
const padFor = (leafDepth: number, depth: number, padding: number) =>
  (leafDepth - depth) * padding;

function pack(packing: Packing, node: TreemapItem, aspect: number): Body[] {
  const { hierarchy, options, floor, unit } = packing;
  const radiusOf = (value: number) => Math.sqrt(value / Math.PI) * unit;
  const children = node.children.map((index) => at(hierarchy.nodes, index));
  const half = options.gap / 2;
  const bodyOf = (child: TreemapItem, circle: Circle): Body => ({
    index: child.index,
    depth: child.depth,
    x: circle.x,
    y: circle.y,
    r: radiusOf(child.value),
  });
  if (children.every((child) => isLeaf(child, floor))) {
    const radii = children.map((child) => radiusOf(child.value) + half);
    return packCircles(radii, aspect).map((circle, i) =>
      bodyOf(at(children, i), circle)
    );
  }
  const clusters = children.map((child): Cluster => {
    const bodies = isLeaf(child, floor)
      ? [bodyOf(child, { x: 0, y: 0, r: 0 })]
      : pack(packing, child, 1);
    const pads = bodies.map((body) =>
      isLeaf(child, floor)
        ? 0
        : padFor(body.depth, child.depth, options.padding)
    );
    const outer =
      bodies.length > 1
        ? contourAround(bodies, pads, options.smooth).outer
        : [0];
    return {
      bodies,
      area: child.value,
      // Nothing smaller than `smooth` may slip into a contour's hollows.
      hull: outer.map((i) => {
        const body = at(bodies, i);
        return {
          x: body.x,
          y: body.y,
          r: Math.max(body.r + at(pads, i) + half, options.smooth),
        };
      }),
    };
  });
  return packClusters(clusters, aspect).flatMap((cluster) => cluster.bodies);
}

function boundsOf(bodies: readonly Body[], pad: (body: Body) => number) {
  let x0 = Number.POSITIVE_INFINITY;
  let y0 = Number.POSITIVE_INFINITY;
  let x1 = Number.NEGATIVE_INFINITY;
  let y1 = Number.NEGATIVE_INFINITY;
  for (const body of bodies) {
    const r = body.r + pad(body);
    x0 = Math.min(x0, body.x - r);
    y0 = Math.min(y0, body.y - r);
    x1 = Math.max(x1, body.x + r);
    y1 = Math.max(y1, body.y + r);
  }
  return { x: x0, y: y0, width: x1 - x0, height: y1 - y0 };
}

const FIT_ROUNDS = 3;

export function layoutBubbles(
  hierarchy: Hierarchy,
  focus: TreemapItem,
  frame: Bounds,
  options: BubbleOptions
): BubbleLayout {
  const floor =
    options.levels > 0 ? focus.depth + options.levels : Number.MAX_SAFE_INTEGER;
  const flat = focus.children.every((index) =>
    isLeaf(at(hierarchy.nodes, index), floor)
  );
  // Only a single group gets a contour of its own; around groups it is noise.
  const rootPad = (body: Body) =>
    flat
      ? options.padding
      : padFor(body.depth, focus.depth + 1, options.padding);
  const aspect = frame.width / frame.height;
  let unit = Math.sqrt((frame.width * frame.height * 0.55) / focus.value);
  let bodies: Body[] = [];
  let bounds: Bounds = frame;
  // Padding is in pixels while circles scale, so the fit is found by repeating.
  for (let round = 0; round < FIT_ROUNDS; round++) {
    bodies = pack({ hierarchy, options, floor, unit }, focus, aspect);
    bounds = boundsOf(bodies, rootPad);
    const ratio = Math.min(
      frame.width / bounds.width,
      frame.height / bounds.height
    );
    if (round === FIT_ROUNDS - 1 || Math.abs(ratio - 1) < 0.03) {
      break;
    }
    unit *= ratio;
  }
  const scale = Math.min(
    1.04,
    frame.width / bounds.width,
    frame.height / bounds.height
  );
  const dx = frame.x + frame.width / 2 - (bounds.x + bounds.width / 2) * scale;
  const dy =
    frame.y + frame.height / 2 - (bounds.y + bounds.height / 2) * scale;
  const placed = bodies.map((body) => ({
    ...body,
    x: body.x * scale + dx,
    y: body.y * scale + dy,
    r: body.r * scale,
  }));

  const contours = new Map<number, Contour>();
  const visit = (node: TreemapItem) => {
    if (isLeaf(node, floor)) {
      return;
    }
    if (node !== focus || flat) {
      const inside = placed.filter((body) => {
        let current = body.index;
        while (current > node.index) {
          current = at(hierarchy.nodes, current).parent;
        }
        return current === node.index;
      });
      contours.set(
        node.index,
        contourAround(
          inside,
          inside.map(
            (body) => padFor(body.depth, node.depth, options.padding) * scale
          ),
          options.smooth * scale
        )
      );
    }
    for (const child of node.children) {
      visit(at(hierarchy.nodes, child));
    }
  };
  visit(focus);
  return {
    circles: new Map(
      placed.map(({ index, x, y, r }) => [index, { x, y, r }] as const)
    ),
    contours,
    leaves: placed.map((body) => body.index),
  };
}
