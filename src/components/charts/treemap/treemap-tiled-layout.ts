/**
 * Space-filling layouts: squared and convex. Both split a parent's area
 * between its children, level by level, with the same gaps and padding.
 */
import {
  at,
  type Bounds,
  clipHalfPlane,
  deepestPoint,
  insetPolygon,
  type Polygon,
  polygonArea,
  polygonBounds,
  rectPolygon,
} from "./treemap-geometry";
import type { Hierarchy, TreemapItem } from "./treemap-hierarchy";
import { type ConvexState, subdivideConvex } from "./treemap-power-diagram";
import { squarify } from "./treemap-squarify";

export interface TiledOptions {
  kind: "squared" | "convex";
  /** Space between sibling groups. */
  groupGap: number;
  /** Space between a group's edge and its children. */
  groupPadding: number;
  /** Levels to show below the focus; deeper nodes are merged. 0 shows all. */
  levels: number;
  /** Size of a group's name, or null for a group that gets none. */
  nameSize?: (node: TreemapItem) => { width: number; height: number } | null;
}

export interface TiledLayout {
  /** Outline of every visible node, before the gap between cells. */
  cells: Map<number, Polygon>;
  /** Visible nodes that are drawn as cells, not as groups. */
  leaves: number[];
  /** Room kept free for the names of groups. */
  names: Map<number, Bounds>;
}

/** Lloyd steps for a fresh convex layout, and for refining an earlier one. */
const SETTLE_STEPS = 14;
const REFINE_STEPS = 2;
const ROUNDS = 16;
const TOLERANCE = 5e-4;
/** A name may not cost a group more than this share of its area. */
const LARGEST_NAME_SHARE = 0.24;

interface Context {
  hierarchy: Hierarchy;
  options: TiledOptions;
  layout: TiledLayout;
  states: Map<number, ConvexState>;
  /** Shares each group settled on last, to start the next round from. */
  shares: Map<number, number[]>;
  /** Groups whose name did not fit once; they stay without one. */
  unnamed: Set<number>;
  focus: TreemapItem;
  floor: number;
}

/** Insets by `distance`, or by less when that would eat most of the cell. */
function insetGently(polygon: Polygon, distance: number): Polygon {
  if (distance <= 0) {
    return polygon;
  }
  const depth = deepestPoint(polygon)?.distance ?? 0;
  return insetPolygon(polygon, Math.min(distance, depth * 0.35));
}

/** Horizontal extent of a convex polygon at height `y`. */
function chordAt(polygon: Polygon, y: number): [number, number] {
  let left = Number.POSITIVE_INFINITY;
  let right = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < polygon.length; i++) {
    const a = at(polygon, i);
    const b = at(polygon, (i + 1) % polygon.length);
    if (Math.min(a.y, b.y) <= y && Math.max(a.y, b.y) >= y) {
      const t = a.y === b.y ? 0 : (y - a.y) / (b.y - a.y);
      const x = a.x + (b.x - a.x) * t;
      left = Math.min(left, x, a.y === b.y ? b.x : x);
      right = Math.max(right, x, a.y === b.y ? b.x : x);
    }
  }
  return [left, right];
}

const NAME_STEP = 3;

/**
 * Highest spot in a convex cell where a box fits, flush with the top edge when
 * that is flat. Everything below it stays convex.
 */
function nameSpot(
  cell: Polygon,
  { width, height }: { width: number; height: number }
): Bounds | null {
  const { y: top, height: tall } = polygonBounds(cell);
  const limit = polygonArea(cell) * LARGEST_NAME_SHARE;
  const roomAt = (y: number): Bounds => {
    const [leftAbove, rightAbove] = chordAt(cell, y + 0.01);
    const [leftBelow, rightBelow] = chordAt(cell, y + height);
    const x = Math.max(leftAbove, leftBelow);
    return { x, y, width: Math.min(rightAbove, rightBelow) - x, height };
  };
  let y = top;
  while (roomAt(y).width < width) {
    y += NAME_STEP;
    if (y + height > top + tall * 0.6) {
      return null;
    }
  }
  if (y > top) {
    // The exact spot, so a name moves smoothly as its group changes size.
    let low = y - NAME_STEP;
    for (let i = 0; i < 12; i++) {
      const middle = (low + y) / 2;
      if (roomAt(middle).width < width) {
        low = middle;
      } else {
        y = middle;
      }
    }
  }
  const above = clipHalfPlane(cell, 0, 1, y + height);
  return polygonArea(above) <= limit ? roomAt(y) : null;
}

/** The part of a group that its children share, below its name. */
function contentOf(context: Context, node: TreemapItem, cell: Polygon) {
  const { layout, options, unnamed, focus } = context;
  const size =
    node === focus || unnamed.has(node.index) ? null : options.nameSize?.(node);
  const spot = size ? nameSpot(cell, size) : null;
  if (!spot) {
    // Deciding once keeps the rounds below from flipping back and forth.
    unnamed.add(node.index);
    layout.names.delete(node.index);
    return insetGently(cell, options.groupPadding);
  }
  layout.names.set(node.index, spot);
  const edge = spot.y + spot.height;
  // The name already separates the top edge, so padding skips that side.
  const inner = insetGently(cell, options.groupPadding);
  return clipHalfPlane(inner, 0, -1, -edge);
}

function split(
  context: Context,
  node: TreemapItem,
  shares: number[],
  content: Polygon
): Polygon[] {
  if (context.options.kind === "squared") {
    return squarify(shares, polygonBounds(content)).map(rectPolygon);
  }
  const previous = context.states.get(node.index);
  const { cells, state } = subdivideConvex(
    shares,
    content,
    previous ? REFINE_STEPS : SETTLE_STEPS,
    previous
  );
  context.states.set(node.index, state);
  return cells;
}

/**
 * Lays out everything below `node`; returns the area its leaves end up with.
 * A group of leaves always fills its content, so while the sizes of groups are
 * still being settled (`final` is false) its leaves are not laid out at all.
 */
function place(
  context: Context,
  node: TreemapItem,
  cell: Polygon,
  final: boolean
): number {
  const { hierarchy, layout, options, floor } = context;
  layout.cells.set(node.index, cell);
  if (node.height === 0 || node.depth >= floor) {
    return polygonArea(cell);
  }
  const children = node.children.map((index) => at(hierarchy.nodes, index));
  const content = contentOf(context, node, cell);
  const hasGroups = children.some(
    (child) => child.height > 0 && child.depth < floor
  );
  if (!hasGroups) {
    if (final) {
      const shares = children.map((child) => child.value);
      for (const [i, polygon] of split(
        context,
        node,
        shares,
        content
      ).entries()) {
        layout.cells.set(at(children, i).index, polygon);
      }
    }
    return polygonArea(content);
  }
  // Gaps, padding and names cost small groups relatively more. Handing the
  // loss back through the shares keeps leaf areas comparable across groups.
  let shares =
    context.shares.get(node.index) ?? children.map((child) => child.value);
  let cells: Polygon[] = [];
  let total = 0;
  for (let round = 0; round < ROUNDS; round++) {
    cells = split(context, node, shares, content).map((polygon) =>
      insetGently(polygon, options.groupGap / 2)
    );
    const areas = cells.map((polygon, i) =>
      place(context, at(children, i), polygon, false)
    );
    total = areas.reduce((sum, area) => sum + area, 0);
    const wanted = children.map((child) => (child.value / node.value) * total);
    const error = Math.max(
      ...wanted.map((area, i) => Math.abs(at(areas, i) / area - 1))
    );
    if (error < TOLERANCE) {
      break;
    }
    shares = shares.map((share, i) => {
      const factor = at(wanted, i) / Math.max(at(areas, i), 1e-6);
      return share * Math.min(2, Math.max(0.5, factor));
    });
  }
  context.shares.set(node.index, shares);
  if (final) {
    for (const [i, polygon] of cells.entries()) {
      place(context, at(children, i), polygon, true);
    }
  }
  return total;
}

export function layoutTiled(
  hierarchy: Hierarchy,
  focus: TreemapItem,
  boundary: Polygon,
  options: TiledOptions
): TiledLayout {
  const layout: TiledLayout = {
    cells: new Map(),
    leaves: [],
    names: new Map(),
  };
  const floor =
    options.levels > 0 ? focus.depth + options.levels : Number.MAX_SAFE_INTEGER;
  const context: Context = {
    hierarchy,
    options,
    layout,
    states: new Map(),
    shares: new Map(),
    unnamed: new Set(),
    focus,
    floor,
  };
  place(context, focus, boundary, true);
  for (const index of layout.cells.keys()) {
    const node = at(hierarchy.nodes, index);
    if (node.height === 0 || node.depth >= floor) {
      layout.leaves.push(index);
    }
  }
  return layout;
}

export interface AreaError {
  max: number;
  mean: number;
}

/** How far cell areas are from being proportional to value (0.01 = 1%). */
export function areaError(
  hierarchy: Hierarchy,
  leaves: readonly number[],
  areaOf: (index: number) => number
): AreaError {
  const areas = leaves.map(areaOf);
  const total = areas.reduce((sum, area) => sum + area, 0);
  const values = leaves.map((index) => at(hierarchy.nodes, index).value);
  const valueTotal = values.reduce((sum, value) => sum + value, 0);
  const errors = areas.map((area, i) =>
    Math.abs(area / total / (at(values, i) / valueTotal) - 1)
  );
  return {
    max: Math.max(0, ...errors),
    mean: errors.reduce((sum, error) => sum + error, 0) / (errors.length || 1),
  };
}
