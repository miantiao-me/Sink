/** Turns data, settings and a size into the exact picture to draw. */
import { type BoundaryKind, boundaryPolygon } from "./treemap-boundary";
import { type BubbleLayout, layoutBubbles } from "./treemap-bubble-layout";
import {
  at,
  type Bounds,
  clamp,
  type Point,
  type Polygon,
  polygonArea,
  polygonBounds,
  resampleOutline,
  roundedCell,
  type Shape,
  shapePath,
  shapeToPolygon,
} from "./treemap-geometry";
import {
  branchOf,
  type Hierarchy,
  type TreemapItem,
} from "./treemap-hierarchy";
import {
  type CellLabel,
  fitLabel,
  LINE_HEIGHT,
  type MeasureText,
} from "./treemap-label-fit";
import { layoutTiled, type TiledLayout } from "./treemap-tiled-layout";

export type TreemapLayout = "squared" | "convex" | "bubbles";
export type TreemapBoundary = BoundaryKind;

/** Everything that decides where things go. Colours are not part of it. */
export interface SceneConfig {
  layout: TreemapLayout;
  boundary: TreemapBoundary;
  boundaryRadius: number;
  levels: number;
  gap: number;
  groupGap: number;
  /** Undefined picks what suits the layout. */
  groupPadding?: number;
  radius: number;
  groupNames: boolean;
  /** Radius of the hollows in a bubble group's outline. */
  smoothing: number;
  labels: { value: boolean; minSize: number; maxSize: number } | null;
  contours: { lines: number; by: "value" | "size" } | null;
}

export interface CellTarget {
  shape: Shape;
  label: CellLabel | null;
  /** Largest circle that fits, in px. */
  inradius: number;
  /** Distance between contour lines, and how many; 0 without contours. */
  ringGap: number;
  ringCount: number;
}

export interface GroupTarget {
  path: string;
  outline: Point[];
  name: CellLabel | null;
}

export interface Scene {
  hierarchy: Hierarchy;
  cells: Map<number, CellTarget>;
  groups: Map<number, GroupTarget>;
  /** Where each visible node sits: what a zoom starts from. */
  bounds: Map<number, Bounds>;
  frame: Bounds;
  focus: number;
  format: (value: number) => string;
}

interface SceneInput {
  hierarchy: Hierarchy;
  focus: TreemapItem;
  config: SceneConfig;
  frame: Bounds;
  format: (value: number) => string;
  measure: MeasureText;
}

export const OUTLINE_POINTS = 240;
const NAME_SIZE = 12;
const NAME_HEIGHT = 22;
const NAME_LINE = NAME_SIZE * LINE_HEIGHT;
const MIN_RING_GAP = 6;
const BUBBLE_PADDING = 8;

/** Type grows with the cell, but only from small to slightly less small. */
const labelSize = (area: number, min: number, max: number) =>
  Math.round(clamp(9.5 + Math.sqrt(area) * 0.028, min, max) * 2) / 2;

function labelFor(
  { config, format, measure }: SceneInput,
  node: TreemapItem,
  polygon: Polygon,
  placement: "corner" | "centre" | "summit"
): CellLabel | null {
  if (!config.labels) {
    return null;
  }
  const { value, minSize, maxSize } = config.labels;
  return fitLabel(polygon, {
    name: node.name,
    value: value ? format(node.value) : null,
    amount: node.value,
    size: labelSize(polygonArea(polygon), minSize, Math.max(minSize, maxSize)),
    minSize,
    padding: placement === "corner" ? 9 : 7,
    placement,
    measure,
  });
}

/** A group's name, with `x` and `y` at the middle of the text. */
function nameLabel(
  { measure }: SceneInput,
  node: TreemapItem,
  place: (width: number) => Point,
  align: number
): CellLabel {
  const width = measure(node.name, NAME_SIZE, true);
  return {
    key: "group",
    lines: [{ text: node.name, strong: true, width }],
    size: NAME_SIZE,
    width,
    height: NAME_LINE,
    align,
    ...place(width),
  };
}

function ringsFor(
  contours: SceneConfig["contours"],
  inradius: number,
  share: number
): Pick<CellTarget, "ringGap" | "ringCount"> {
  if (!contours || contours.lines < 1) {
    return { ringGap: 0, ringCount: 0 };
  }
  if (contours.by === "size") {
    const ringGap = 44 / (contours.lines + 1);
    return { ringGap, ringCount: Math.floor((inradius * 0.94) / ringGap) };
  }
  const ringCount = Math.min(
    Math.max(1, Math.round(contours.lines * Math.sqrt(share))),
    Math.floor(inradius / MIN_RING_GAP)
  );
  return { ringGap: inradius / (ringCount + 0.8), ringCount };
}

const largestOf = (hierarchy: Hierarchy, leaves: readonly number[]) =>
  Math.max(...leaves.map((index) => at(hierarchy.nodes, index).value));

function tiledLayoutFor(input: SceneInput): TiledLayout {
  const { config, frame, hierarchy, focus, measure } = input;
  const squared = config.layout === "squared";
  const hasGroups = focus.children.some(
    (index) => at(hierarchy.nodes, index).height > 0 && config.levels !== 1
  );
  // Gaps are taken off every cell; growing the frame by the same amount keeps
  // the outer cells flush with it.
  const bleed = config.gap / 2 + (hasGroups ? config.groupGap / 2 : 0);
  const outer = {
    x: frame.x - bleed,
    y: frame.y - bleed,
    width: frame.width + bleed * 2,
    height: frame.height + bleed * 2,
  };
  return layoutTiled(
    hierarchy,
    focus,
    boundaryPolygon(
      squared ? "rectangle" : config.boundary,
      outer,
      squared ? 0 : config.boundaryRadius
    ),
    {
      kind: squared ? "squared" : "convex",
      groupGap: config.groupGap,
      groupPadding: config.groupPadding ?? 0,
      levels: config.levels,
      nameSize: config.groupNames
        ? (node) => ({
            width: measure(node.name, NAME_SIZE, true) + 12,
            height: NAME_HEIGHT,
          })
        : undefined,
    }
  );
}

function buildTiled(input: SceneInput) {
  const { config, hierarchy, focus } = input;
  const layout = tiledLayoutFor(input);
  const squared = config.layout === "squared";
  const cells: Scene["cells"] = new Map();
  const groups: Scene["groups"] = new Map();
  const bounds: Scene["bounds"] = new Map();
  const leaves = new Set(layout.leaves);
  const largest = largestOf(hierarchy, layout.leaves);
  const flowing = config.contours ? "summit" : "centre";
  for (const [index, cell] of layout.cells) {
    const node = at(hierarchy.nodes, index);
    bounds.set(index, polygonBounds(cell));
    if (leaves.has(index)) {
      const { shape, inradius } = roundedCell(cell, config.gap, config.radius);
      cells.set(index, {
        shape,
        label: labelFor(
          input,
          node,
          shapeToPolygon(shape),
          squared && !config.contours ? "corner" : flowing
        ),
        inradius,
        ...ringsFor(config.contours, inradius, node.value / largest),
      });
    } else if (node !== focus) {
      const padding = config.groupPadding ?? 0;
      const { shape } = roundedCell(cell, 0, config.radius + padding);
      const room = layout.names.get(index);
      groups.set(index, {
        path: shapePath(shape),
        outline: resampleOutline(shapeToPolygon(shape), OUTLINE_POINTS),
        name: room
          ? nameLabel(
              input,
              node,
              (width) => ({
                x: squared
                  ? room.x + config.gap / 2 + 1 + width / 2
                  : room.x + room.width / 2,
                y: room.y + room.height / 2 - 1,
              }),
              squared ? 0 : 0.5
            )
          : null,
      });
    }
  }
  return { cells, groups, bounds };
}

const NAME_CLEARANCE = 5;

/**
 * Names go next to a group's outline, as close to its top as free space
 * allows. A group with no room around it stays without one.
 */
function bubbleNames(input: SceneInput, layout: BubbleLayout, padding: number) {
  const { hierarchy, focus, frame, config } = input;
  const names = new Map<number, CellLabel>();
  if (!config.groupNames) {
    return names;
  }
  const taken: Bounds[] = [];
  const obstacles = [...layout.circles].map(([index, { x, y, r }]) => {
    const branch = branchOf(hierarchy, focus.index, index);
    const levels =
      at(hierarchy.nodes, index).depth - at(hierarchy.nodes, branch).depth;
    return { x, y, r: r + levels * padding + NAME_CLEARANCE };
  });
  const isFree = (box: Bounds) =>
    box.x >= frame.x &&
    box.y >= frame.y &&
    box.x + box.width <= frame.x + frame.width &&
    box.y + box.height <= frame.y + frame.height &&
    obstacles.every(({ x, y, r }) => {
      const dx = x - clamp(x, box.x, box.x + box.width);
      const dy = y - clamp(y, box.y, box.y + box.height);
      return dx * dx + dy * dy > r * r;
    }) &&
    taken.every(
      (other) =>
        box.x > other.x + other.width + 6 ||
        other.x > box.x + box.width + 6 ||
        box.y > other.y + other.height ||
        other.y > box.y + box.height
    );
  for (const index of focus.children) {
    const contour = layout.contours.get(index);
    if (!contour) {
      continue;
    }
    const node = at(hierarchy.nodes, index);
    const { x, y, width, height } = polygonBounds(contour.outline);
    const centre = { x: x + width / 2, y: y + height / 2 };
    let best: CellLabel | null = null;
    let bestScore = Number.POSITIVE_INFINITY;
    for (const point of contour.outline) {
      const dx = point.x - centre.x;
      const dy = point.y - centre.y;
      const length = Math.hypot(dx, dy) || 1;
      const ux = dx / length;
      const uy = dy / length;
      const label = nameLabel(
        input,
        node,
        (textWidth) => {
          const out =
            NAME_CLEARANCE +
            1 +
            Math.min(
              Math.abs(ux) > 0.01 ? textWidth / 2 / Math.abs(ux) : 1e6,
              Math.abs(uy) > 0.01 ? NAME_LINE / 2 / Math.abs(uy) : 1e6
            );
          return { x: point.x + ux * out, y: point.y + uy * out };
        },
        0.5
      );
      // 0 straight above, 1 straight below, sides in between.
      const score = (1 + uy) / 2;
      if (
        score < bestScore &&
        isFree({
          x: label.x - label.width / 2,
          y: label.y - label.height / 2,
          width: label.width,
          height: label.height,
        })
      ) {
        best = label;
        bestScore = score;
      }
    }
    if (best) {
      names.set(index, best);
      taken.push({
        x: best.x - best.width / 2,
        y: best.y - best.height / 2,
        width: best.width,
        height: best.height,
      });
    }
  }
  return names;
}

function buildBubbles(input: SceneInput) {
  const { config, hierarchy, focus, frame } = input;
  const padding = config.groupPadding ?? BUBBLE_PADDING;
  const layout = layoutBubbles(hierarchy, focus, frame, {
    gap: config.gap,
    padding,
    smooth: config.smoothing,
    levels: config.levels,
  });
  const names = bubbleNames(input, layout, padding);
  const cells: Scene["cells"] = new Map();
  const groups: Scene["groups"] = new Map();
  const bounds: Scene["bounds"] = new Map([[focus.index, frame]]);
  const largest = largestOf(hierarchy, layout.leaves);
  for (const [index, { x, y, r }] of layout.circles) {
    const node = at(hierarchy.nodes, index);
    const shape: Shape = { core: [{ x, y }], r };
    bounds.set(index, { x: x - r, y: y - r, width: r * 2, height: r * 2 });
    cells.set(index, {
      shape,
      label: labelFor(input, node, shapeToPolygon(shape), "centre"),
      inradius: r,
      ...ringsFor(config.contours, r, node.value / largest),
    });
  }
  for (const [index, { path, outline }] of layout.contours) {
    bounds.set(index, polygonBounds(outline));
    groups.set(index, {
      path,
      outline: resampleOutline(outline, OUTLINE_POINTS),
      name: names.get(index) ?? null,
    });
  }
  return { cells, groups, bounds };
}

function buildScene(input: SceneInput): Scene {
  const { config, format, frame, focus, hierarchy } = input;
  const parts =
    config.layout === "bubbles" ? buildBubbles(input) : buildTiled(input);
  return { ...parts, format, hierarchy, frame, focus: focus.index };
}

const CACHED_SCENES = 24;

/** Builds scenes for one data set, keeping recent ones for the way back. */
export function createSceneBuilder(
  source: Pick<SceneInput, "hierarchy" | "format" | "measure">
) {
  const scenes = new Map<string, Scene>();
  return (focus: TreemapItem, config: SceneConfig, frame: Bounds): Scene => {
    const key = JSON.stringify([focus.index, config, frame]);
    const known = scenes.get(key);
    if (known) {
      return known;
    }
    const scene = buildScene({ ...source, focus, config, frame });
    const [oldest] = scenes.keys();
    if (scenes.size >= CACHED_SCENES && oldest !== undefined) {
      scenes.delete(oldest);
    }
    scenes.set(key, scene);
    return scene;
  };
}
