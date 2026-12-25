/**
 * Draws scenes into an SVG and animates between them, one frame at a time and
 * without React. Every transition starts from what is on screen, so a drill, a
 * layout switch or a data change can interrupt any other.
 */
import { animate, cubicBezier } from "motion/react";
import { CONTOUR_DEPTH, CONTOUR_OPACITY } from "./treemap-colors";
import {
  at,
  type Bounds,
  type ConvexPair,
  insetPolygon,
  interpolatePair,
  lerp,
  type Point,
  pairConvex,
  polygonBounds,
  type Shape,
  shapeContains,
  shapePath,
  type Zoom,
  zoomPoint,
  zoomShape,
} from "./treemap-geometry";
import type { Hierarchy } from "./treemap-hierarchy";
import type { CellLabel } from "./treemap-label-fit";
import type { Scene } from "./treemap-scene";

export const NAME_WEIGHT = 560;
export const VALUE_WEIGHT = 450;

const SVG = "http://www.w3.org/2000/svg";
const EASE_OUT = cubicBezier(0.22, 1, 0.36, 1);
const EASE_IN_OUT = cubicBezier(0.65, 0, 0.15, 1);

export type Ease = (t: number) => number;

const CUBIC_BEZIER = /^cubic-bezier\(([^)]+)\)$/;
const EASE_KEYWORDS: Record<string, Ease> = {
  linear: (t) => t,
  ease: cubicBezier(0.25, 0.1, 0.25, 1),
  "ease-in": cubicBezier(0.42, 0, 1, 1),
  "ease-out": cubicBezier(0, 0, 0.58, 1),
  "ease-in-out": cubicBezier(0.42, 0, 0.58, 1),
};

/**
 * A CSS easing as a function. Curves that overshoot stop at the target:
 * shapes pushed past it would overlap their neighbours.
 */
export function parseEasing(easing: string | undefined): Ease | undefined {
  if (!easing) {
    return;
  }
  const css = easing.trim();
  const numbers = CUBIC_BEZIER.exec(css)?.[1]?.split(",").map(Number) ?? [];
  const [x1, y1, x2, y2] = numbers;
  if (
    x1 === undefined ||
    y1 === undefined ||
    x2 === undefined ||
    y2 === undefined ||
    numbers.some(Number.isNaN)
  ) {
    return EASE_KEYWORDS[css];
  }
  const curve = cubicBezier(x1, y1, x2, y2);
  return (t) => unit(curve(t));
}
/** Shapes count as gone below this opacity. */
const INVISIBLE = 0.004;

const linear = (t: number) => t;
const unit = (t: number) => Math.min(1, Math.max(0, t));

interface CellState {
  shape: Shape;
  opacity: number;
  inradius: number;
  ringGap: number;
  ringCount: number;
  ringOpacity: number;
}

interface LabelState {
  label: CellLabel;
  opacity: number;
}

interface GroupState {
  outline: Point[];
  /** Exact path, available when the outline is not in between two scenes. */
  path: string | null;
  opacity: number;
}

interface CellTrack {
  index: number;
  delay: number;
  from: CellState;
  to: CellState;
  pair: ConvexPair;
  leaving: boolean;
}

interface LabelTrack {
  index: number;
  delay: number;
  from: LabelState | null;
  to: LabelState | null;
  /** Another cell passes over this label on the way: fade it meanwhile. */
  crossed: boolean;
}

interface GroupTrack {
  index: number;
  delay: number;
  from: GroupState;
  to: GroupState;
}

/** `unfold` grows cells out of their group, `grow` out of their own middle. */
export type TreemapEnter = "unfold" | "grow" | "fade" | "none";

export type Transition =
  | { kind: "cut" }
  | { kind: "enter"; enter: TreemapEnter }
  | { kind: "morph" }
  | { kind: "zoom"; from: number; into: boolean };

export interface Timing {
  duration: number;
  stagger: number;
  /** Replaces the built-in curves. */
  ease?: Ease;
  /** Runs when the transition has ended, and not when another replaces it. */
  onSettle?: () => void;
}

function zoomToFill(from: Bounds, to: Bounds): Zoom {
  const scale = Math.max(to.width / from.width, to.height / from.height);
  return {
    scale,
    x: to.x + to.width / 2 - (from.x + from.width / 2) * scale,
    y: to.y + to.height / 2 - (from.y + from.height / 2) * scale,
  };
}

const centreOf = ({ x, y, width, height }: Bounds): Point => ({
  x: x + width / 2,
  y: y + height / 2,
});

const collapse = (shape: Shape, scale: number, about: Point): Shape =>
  zoomShape(shape, {
    scale,
    x: about.x * (1 - scale),
    y: about.y * (1 - scale),
  });

function middle(shape: Shape): Point {
  const n = shape.core.length;
  return {
    x: shape.core.reduce((sum, p) => sum + p.x, 0) / n,
    y: shape.core.reduce((sum, p) => sum + p.y, 0) / n,
  };
}

const polylinePath = (points: readonly Point[]) =>
  `M${points.map((p) => `${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join("L")}Z`;

function indexed<T extends Element>(root: Element, attribute: string) {
  const found = new Map<number, T>();
  for (const element of root.querySelectorAll<T>(`[${attribute}]`)) {
    found.set(Number(element.getAttribute(attribute)), element);
  }
  return found;
}

/** Moves states to the indexes the same nodes have in new data. */
function carryOver<T>(
  states: Map<number, T>,
  previous: Hierarchy,
  next: Hierarchy
): Map<number, T> {
  const carried = new Map<number, T>();
  for (const [key, state] of states) {
    const id = at(previous.nodes, Math.abs(key)).id;
    const index = next.byId.get(id)?.index;
    if (index !== undefined) {
      carried.set(key < 0 ? -index : index, state);
    }
  }
  return carried;
}

export class TreemapEngine {
  private readonly svg: SVGSVGElement;
  private cellNodes = new Map<number, SVGGElement>();
  private labelNodes = new Map<number, SVGGElement>();
  private nameNodes = new Map<number, SVGGElement>();
  private groupNodes = new Map<number, SVGPathElement>();
  private outlineNode: SVGPathElement | null = null;
  private cells = new Map<number, CellState>();
  /** Cell labels by node index, group names by `-index`. */
  private labels = new Map<number, LabelState>();
  private groups = new Map<number, GroupState>();
  private paths = new Map<number, string>();
  private cellTracks: CellTrack[] = [];
  private labelTracks: LabelTrack[] = [];
  private groupTracks: GroupTrack[] = [];
  private scene: Scene | null = null;
  private playback: { stop: () => void } | null = null;
  private running = false;
  private total = 0;
  private duration = 0;
  private ease: Ease = EASE_IN_OUT;
  private hot = -1;

  constructor(svg: SVGSVGElement) {
    this.svg = svg;
  }

  /** React may have added, removed or reused elements since the last scene. */
  private collectNodes() {
    this.cellNodes = indexed(this.svg, "data-cell");
    this.labelNodes = indexed(this.svg, "data-label");
    this.nameNodes = indexed(this.svg, "data-name");
    // A hover fade would lag behind the opacity set on every frame.
    for (const node of [
      ...this.cellNodes.values(),
      ...this.nameNodes.values(),
    ]) {
      node.style.transition = "";
    }
    this.groupNodes = indexed(this.svg, "data-group");
    this.outlineNode = this.svg.querySelector("[data-hot-outline]");
  }

  /** Moves from whatever is drawn now to `scene`. */
  show(scene: Scene, transition: Transition, timing: Timing) {
    const interrupted = this.running;
    this.playback?.stop();
    const previous = this.scene;
    this.scene = scene;
    this.collectNodes();
    if (previous && previous.hierarchy !== scene.hierarchy) {
      const trees = [previous.hierarchy, scene.hierarchy] as const;
      this.cells = carryOver(this.cells, ...trees);
      this.labels = carryOver(this.labels, ...trees);
      this.groups = carryOver(this.groups, ...trees);
      this.paths = carryOver(this.paths, ...trees);
    }
    if (transition.kind === "enter") {
      this.cells.clear();
      this.labels.clear();
      this.groups.clear();
    }
    const zoom = this.zoomFor(previous, scene, transition);
    this.buildCells(scene, transition, zoom, timing);
    this.buildGroups(scene, transition, zoom, timing);
    this.buildLabels(scene, transition, zoom);

    // A resize or slider during a transition bends it instead of ending it.
    const bends = transition.kind === "cut" && interrupted;
    const instant =
      timing.duration <= 0 || (transition.kind === "cut" && !bends);
    this.duration = instant ? 0 : timing.duration;
    const delays = this.cellTracks.map((track) => track.delay);
    this.total = this.duration + (instant ? 0 : Math.max(0, ...delays));
    const usual =
      transition.kind === "enter" || interrupted ? EASE_OUT : EASE_IN_OUT;
    this.ease = timing.ease ?? usual;
    if (instant) {
      this.draw(1);
      this.settle();
      timing.onSettle?.();
      return;
    }
    this.markCrossings();
    this.running = true;
    this.draw(0);
    this.playback = animate(0, 1, {
      duration: this.total / 1000,
      ease: linear,
      onUpdate: (t) => this.draw(t),
      onComplete: () => {
        this.settle();
        timing.onSettle?.();
      },
    });
  }

  /** Holds the last transition at `t` (0 to 1) without ending it. */
  seek(t: number) {
    this.playback?.stop();
    this.running = true;
    this.draw(t);
  }

  /** Jumps to the end of the transition `seek` was holding. */
  finish() {
    if (this.running) {
      this.playback?.stop();
      this.draw(1);
      this.settle();
    }
  }

  /** Outlines one cell or group; -1 clears it. */
  outline(index: number) {
    this.hot = index;
    this.drawOutline();
  }

  stop() {
    this.playback?.stop();
  }

  private zoomFor(
    previous: Scene | null,
    scene: Scene,
    transition: Transition
  ): Zoom | null {
    if (transition.kind !== "zoom" || !previous) {
      return null;
    }
    const start = transition.into
      ? previous.bounds.get(scene.focus)
      : scene.bounds.get(transition.from);
    return start ? zoomToFill(start, scene.frame) : null;
  }

  private entering(
    index: number,
    scene: Scene,
    transition: Transition,
    zoom: Zoom | null
  ): CellState {
    const target = scene.cells.get(index);
    const shape = target?.shape ?? { core: [{ x: 0, y: 0 }], r: 0 };
    const base = {
      opacity: 0,
      inradius: target?.inradius ?? 0,
      ringGap: 0,
      ringCount: 0,
      ringOpacity: 0,
    };
    if (transition.kind === "zoom" && zoom) {
      return {
        ...base,
        // Zooming out, siblings come back from outside the frame.
        shape: transition.into
          ? collapse(shape, 0.6, middle(shape))
          : zoomShape(shape, zoom),
      };
    }
    if (transition.kind === "enter" && transition.enter === "unfold") {
      const parent = this.parentCentre(index, scene) ?? centreOf(scene.frame);
      return { ...base, shape: collapse(shape, 0.12, parent) };
    }
    if (transition.kind === "enter" && transition.enter === "fade") {
      return { ...base, shape };
    }
    return { ...base, shape: collapse(shape, 0.2, middle(shape)) };
  }

  /** Where a point comes in the sweep from top left to bottom right. */
  private orderOf({ x, y }: Point, { frame }: Scene): number {
    return unit(
      ((x - frame.x) / frame.width) * 0.7 + ((y - frame.y) / frame.height) * 0.3
    );
  }

  private parentCentre(index: number, scene: Scene): Point | null {
    const parent = at(scene.hierarchy.nodes, index).parent;
    const bounds = scene.bounds.get(parent);
    return bounds && parent !== scene.focus ? centreOf(bounds) : null;
  }

  private buildCells(
    scene: Scene,
    transition: Transition,
    zoom: Zoom | null,
    { stagger }: Timing
  ) {
    // Neighbours only stay together in a zoom if they all move at once.
    const spread = transition.kind === "zoom" ? 0 : stagger;
    this.cellTracks = [];
    for (const index of new Set([
      ...this.cells.keys(),
      ...scene.cells.keys(),
    ])) {
      const target = scene.cells.get(index);
      const from =
        this.cells.get(index) ?? this.entering(index, scene, transition, zoom);
      const to: CellState = target
        ? {
            shape: target.shape,
            opacity: 1,
            inradius: target.inradius,
            ringGap: target.ringGap,
            ringCount: target.ringCount,
            ringOpacity: target.ringCount > 0 ? 1 : 0,
          }
        : {
            ...from,
            opacity: 0,
            shape:
              zoom && transition.kind === "zoom" && transition.into
                ? zoomShape(from.shape, zoom)
                : collapse(from.shape, 0.6, middle(from.shape)),
          };
      const own = this.orderOf(middle(to.shape), scene);
      const parent = this.parentCentre(index, scene);
      // A group moves as one, with its cells only slightly apart.
      const order = parent
        ? this.orderOf(parent, scene) * 0.8 + own * 0.2
        : own;
      this.cellTracks.push({
        index,
        delay: order * spread,
        // New lines fade in at their final spacing.
        from:
          from.ringCount === 0
            ? { ...from, ringGap: to.ringGap, ringCount: to.ringCount }
            : from,
        to:
          to.ringCount === 0
            ? { ...to, ringGap: from.ringGap, ringCount: from.ringCount }
            : to,
        pair: pairConvex(from.shape.core, to.shape.core),
        leaving: !target,
      });
    }
  }

  private buildLabels(scene: Scene, transition: Transition, zoom: Zoom | null) {
    const targets = new Map<number, CellLabel>();
    for (const [index, { label }] of scene.cells) {
      if (label) {
        targets.set(index, label);
      }
    }
    for (const [index, { name }] of scene.groups) {
      if (name) {
        targets.set(-index, name);
      }
    }
    const delays = new Map(
      [...this.cellTracks, ...this.groupTracks].map((track) => [
        track.index,
        track.delay,
      ])
    );
    this.labelTracks = [];
    for (const index of new Set([...this.labels.keys(), ...targets.keys()])) {
      const target = targets.get(index);
      const from = this.labels.get(index) ?? null;
      let to: LabelState | null = target ? { label: target, opacity: 1 } : null;
      if (!to && from && zoom && transition.kind === "zoom") {
        const label = transition.into
          ? { ...from.label, ...zoomPoint(from.label, zoom) }
          : from.label;
        to = { label, opacity: 0 };
      }
      this.labelTracks.push({
        index,
        delay: delays.get(Math.abs(index)) ?? 0,
        from,
        to,
        crossed: false,
      });
    }
  }

  private buildGroups(
    scene: Scene,
    transition: Transition,
    zoom: Zoom | null,
    { stagger }: Timing
  ) {
    this.groupTracks = [];
    for (const index of new Set([
      ...this.groups.keys(),
      ...scene.groups.keys(),
    ])) {
      const target = scene.groups.get(index);
      const current = this.groups.get(index);
      const zooming = zoom && transition.kind === "zoom";
      const moved = (points: Point[], active: boolean) =>
        zooming && active ? points.map((p) => zoomPoint(p, zoom)) : points;
      const into = transition.kind === "zoom" && transition.into;
      const from: GroupState = current ?? {
        outline: moved(target?.outline ?? [], !into),
        path: null,
        opacity: 0,
      };
      const to: GroupState = target
        ? { outline: target.outline, path: target.path, opacity: 1 }
        : { outline: moved(from.outline, into), path: null, opacity: 0 };
      const bounds = scene.bounds.get(index);
      const order = bounds ? this.orderOf(centreOf(bounds), scene) : 0;
      const spread = transition.kind === "zoom" ? 0 : stagger;
      this.groupTracks.push({ index, delay: order * spread, from, to });
    }
  }

  /** Samples the transition for cells that will slide over a label. */
  private markCrossings() {
    const moving = this.labelTracks.filter(
      (track) => track.index > 0 && track.from && track.to
    );
    for (const t of CROSSING_SAMPLES) {
      const shapes = this.cellTracks.map((track) => {
        const eased = this.ease(this.progress(t, track.delay));
        const core = interpolatePair(track.pair, eased);
        const r = lerp(track.from.shape.r, track.to.shape.r, eased);
        const { x, y, width, height } = polygonBounds(core);
        return {
          index: track.index,
          shape: { core, r },
          x0: x - r,
          y0: y - r,
          x1: x + width + r,
          y1: y + height + r,
        };
      });
      for (const track of moving) {
        const { from, to } = track;
        if (track.crossed || !(from && to)) {
          continue;
        }
        const box = blendLabels(
          from.label,
          to.label,
          this.ease(this.progress(t, track.delay))
        );
        const left = box.x - box.width / 2;
        const right = box.x + box.width / 2;
        const top = box.y - box.height / 2;
        const bottom = box.y + box.height / 2;
        track.crossed = shapes.some(
          (cell) =>
            // Cells are painted in index order: only later ones can cover.
            cell.index > track.index &&
            cell.x0 < right &&
            cell.x1 > left &&
            cell.y0 < bottom &&
            cell.y1 > top &&
            [left, (left + right) / 2, right].some((x) =>
              [top, box.y, bottom].some((y) =>
                shapeContains(cell.shape, { x, y })
              )
            )
        );
      }
    }
  }

  private progress(t: number, delay: number) {
    return this.duration > 0
      ? unit((t * this.total - delay) / this.duration)
      : 1;
  }

  private draw(t: number) {
    for (const track of this.groupTracks) {
      this.drawGroup(track, this.ease(this.progress(t, track.delay)));
    }
    // Labels first: contour lines have to know where they are.
    for (const track of this.labelTracks) {
      const p = this.progress(t, track.delay);
      this.drawLabel(track, p, this.ease(p));
    }
    for (const track of this.cellTracks) {
      const p = this.progress(t, track.delay);
      this.drawCell(track, p, this.ease(p));
    }
    this.drawOutline();
  }

  private drawCell(track: CellTrack, p: number, eased: number) {
    const { index, from, to, pair } = track;
    const node = this.cellNodes.get(index);
    if (!node) {
      return;
    }
    const done = p >= 1;
    const shape: Shape = done
      ? to.shape
      : {
          core: interpolatePair(pair, eased),
          r: lerp(from.shape.r, to.shape.r, eased),
        };
    const state: CellState = {
      shape,
      // Leaving shapes clear out early, arriving ones are solid by midway.
      opacity: lerp(
        from.opacity,
        to.opacity,
        unit(p * (track.leaving ? 3 : 2))
      ),
      inradius: lerp(from.inradius, to.inradius, eased),
      ringGap: lerp(from.ringGap, to.ringGap, eased),
      ringCount: to.ringCount,
      ringOpacity: lerp(from.ringOpacity, to.ringOpacity, eased),
    };
    this.cells.set(index, state);
    const path = shapePath(shape);
    this.paths.set(index, path);
    node.firstElementChild?.setAttribute("d", path);
    this.fade(node, state.opacity);
    node.style.pointerEvents = track.leaving ? "none" : "";
    this.drawRings(node, index, state);
  }

  private drawRings(node: SVGGElement, index: number, state: CellState) {
    const holder = node.children[1];
    if (!holder) {
      return;
    }
    const count = state.ringOpacity > INVISIBLE ? state.ringCount : 0;
    while (holder.childElementCount > count) {
      holder.lastElementChild?.remove();
    }
    if (count === 0) {
      return;
    }
    while (holder.childElementCount < count) {
      holder.append(document.createElementNS(SVG, "path"));
    }
    holder.setAttribute("opacity", state.ringOpacity.toFixed(3));
    const label = this.scene?.cells.get(index)?.label
      ? this.labels.get(index)?.label
      : undefined;
    const { core, r } = state.shape;
    let ring = 0;
    let drawn = 0;
    for (const path of holder.children) {
      ring++;
      const depth = ring * state.ringGap;
      // Lines get rounder towards the summit, like contours on a hill.
      const corner = Math.min(r + depth * 0.6, (state.inradius - depth) * 0.6);
      const line: Shape =
        core.length === 1
          ? { core, r: r - depth }
          : {
              core: corner > 1 ? insetPolygon(core, depth + corner - r) : [],
              r: corner,
            };
      const clear =
        line.core.length > 0 &&
        line.r > 0 &&
        (!label || framesLabel(line, label));
      path.setAttribute("d", clear ? shapePath(line) : "");
      drawn += clear ? 1 : 0;
    }
    const depth = 100 * (1 - (1 - CONTOUR_OPACITY) ** drawn);
    node.style.setProperty(CONTOUR_DEPTH, `${depth.toFixed(1)}%`);
  }

  private drawLabel(track: LabelTrack, p: number, eased: number) {
    const { index, from, to } = track;
    const node =
      index < 0 ? this.nameNodes.get(-index) : this.labelNodes.get(index);
    if (!node) {
      return;
    }
    const same = from && to && from.label.key === to.label.key;
    let state: LabelState | null;
    if (from && to && same) {
      const dip = track.crossed ? Math.max(1 - p * 6, p * 4 - 3, 0) : 1;
      state = {
        label: this.countValues(
          from.label,
          blendLabels(from.label, to.label, eased),
          eased
        ),
        opacity:
          dip *
          lerp(
            from.opacity,
            to.opacity,
            to.opacity > from.opacity ? unit(p * 2 - 1) : unit(p * 3)
          ),
      };
    } else if (from && p < 0.5) {
      state = {
        label: from.label,
        opacity: from.opacity * (1 - unit(p * 5)),
      };
    } else {
      state = to && {
        label: to.label,
        opacity: to.opacity * unit((p - 0.65) / 0.35),
      };
    }
    if (!state) {
      this.fade(node, 0);
      return;
    }
    this.labels.set(index, state);
    this.fade(node, state.opacity);
    if (state.opacity > INVISIBLE) {
      writeLabel(node, state.label);
    }
  }

  /** Lets a value that changed count to its new number. */
  private countValues(from: CellLabel, blend: CellLabel, t: number) {
    const start = from.lines.at(-1)?.value;
    const last = blend.lines.at(-1);
    const end = last?.value;
    if (
      !(this.scene && last) ||
      start === undefined ||
      end === undefined ||
      start === end ||
      t >= 1
    ) {
      return blend;
    }
    const value = lerp(start, end, t);
    return {
      ...blend,
      lines: [
        ...blend.lines.slice(0, -1),
        { ...last, value, text: this.scene.format(value) },
      ],
    };
  }

  private drawGroup({ index, from, to }: GroupTrack, eased: number) {
    const node = this.groupNodes.get(index);
    if (!node) {
      return;
    }
    const outline =
      eased >= 1
        ? to.outline
        : from.outline.map((p, i) => {
            const q = at(to.outline, i);
            return { x: lerp(p.x, q.x, eased), y: lerp(p.y, q.y, eased) };
          });
    const state: GroupState = {
      outline,
      path: eased >= 1 ? to.path : null,
      opacity: lerp(from.opacity, to.opacity, eased),
    };
    this.groups.set(index, state);
    const path = state.path ?? polylinePath(outline);
    this.paths.set(index, path);
    node.setAttribute("d", path);
    this.fade(node, state.opacity);
  }

  private fade(node: SVGElement, opacity: number) {
    if (opacity <= INVISIBLE) {
      node.style.display = "none";
      return;
    }
    node.style.display = "";
    node.setAttribute("opacity", opacity >= 1 ? "1" : opacity.toFixed(3));
  }

  private drawOutline() {
    const path = this.hot >= 0 ? this.paths.get(this.hot) : undefined;
    this.outlineNode?.setAttribute("d", path ?? "");
  }

  /** Drops everything that finished leaving. */
  private settle() {
    this.running = false;
    for (const [states, key] of [
      [this.cells, "cells"],
      [this.groups, "groups"],
    ] as const) {
      for (const index of [...states.keys()]) {
        if (!this.scene?.[key].has(index)) {
          states.delete(index);
          this.paths.delete(index);
        }
      }
    }
    for (const track of this.labelTracks) {
      if (!track.to || track.to.opacity === 0) {
        this.labels.delete(track.index);
      }
    }
  }
}

/** Moments of a transition checked for cells passing over labels. */
const CROSSING_SAMPLES = [0.15, 0.3, 0.45, 0.6, 0.75, 0.9];

function blendLabels(from: CellLabel, to: CellLabel, t: number): CellLabel {
  return {
    ...to,
    x: lerp(from.x, to.x, t),
    y: lerp(from.y, to.y, t),
    width: lerp(from.width, to.width, t),
    height: lerp(from.height, to.height, t),
    size: lerp(from.size, to.size, t),
    align: lerp(from.align, to.align, t),
  };
}

const LABEL_CLEARANCE = 5;

/** The label sits on the plateau: a line has to pass all the way around it. */
function framesLabel(line: Shape, label: CellLabel): boolean {
  const dx = label.width / 2 + LABEL_CLEARANCE;
  const dy = label.height / 2;
  return [-dx, dx].every((x) =>
    [-dy, dy].every((y) =>
      shapeContains(line, { x: label.x + x, y: label.y + y })
    )
  );
}

/** Positions up to three lines of text inside the label box. */
function writeLabel(node: SVGGElement, label: CellLabel) {
  const step = label.height / label.lines.length;
  const left = label.x - label.width / 2;
  const top = label.y - label.height / 2;
  for (let i = 0; i < node.children.length; i++) {
    const text = at([...node.children], i) as SVGTextElement;
    const line = label.lines[i];
    const content = line?.text ?? "";
    if (text.textContent !== content) {
      text.textContent = content;
    }
    if (line) {
      const x = left + (label.width - line.width) * label.align;
      const y = top + step * (i + 0.5) + label.size * 0.35;
      text.setAttribute("x", x.toFixed(2));
      text.setAttribute("y", y.toFixed(2));
      text.setAttribute("font-size", label.size.toFixed(2));
      text.style.fontWeight = `${line.strong ? NAME_WEIGHT : VALUE_WEIGHT}`;
    }
  }
}
