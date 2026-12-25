"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { colorAlpha } from "./dom-mask";

/**
 * Pointer presence for hover-reactive effects. Tracks the pointer over
 * `target` in client px and eases a 0–1 presence in and out, so the effect
 * swells under the cursor and lets go softly when it leaves.
 */
export interface PointerState {
  clientX: number;
  clientY: number;
  inside: boolean;
  presence: number;
}

const PRESENCE_IN_S = 0.15;
const PRESENCE_OUT_S = 0.45;

export function usePointerPresence(
  target: HTMLElement | null | undefined,
  enabled: boolean,
  onActivity: () => void
) {
  const state = useRef<PointerState>({
    clientX: 0,
    clientY: 0,
    inside: false,
    presence: 0,
  });
  const activity = useRef(onActivity);
  activity.current = onActivity;

  useEffect(() => {
    if (!(target && enabled)) {
      state.current.inside = false;
      return;
    }
    const move = (event: PointerEvent) => {
      state.current.clientX = event.clientX;
      state.current.clientY = event.clientY;
      state.current.inside = true;
      activity.current();
    };
    const leave = () => {
      state.current.inside = false;
      activity.current();
    };
    target.addEventListener("pointermove", move);
    target.addEventListener("pointerdown", move);
    target.addEventListener("pointerleave", leave);
    target.addEventListener("pointercancel", leave);
    return () => {
      target.removeEventListener("pointermove", move);
      target.removeEventListener("pointerdown", move);
      target.removeEventListener("pointerleave", leave);
      target.removeEventListener("pointercancel", leave);
      state.current.inside = false;
    };
  }, [target, enabled]);

  return state;
}

/** Ease presence toward the pointer's in/out state. True while still non-zero. */
export function stepPresence(
  pointer: PointerState,
  dt: number,
  inside = pointer.inside
) {
  const goal = inside ? 1 : 0;
  const tau = inside ? PRESENCE_IN_S : PRESENCE_OUT_S;
  pointer.presence += (goal - pointer.presence) * (1 - Math.exp(-dt / tau));
  if (!inside && pointer.presence < 0.004) {
    pointer.presence = 0;
  }
  return pointer.presence > 0;
}

/** Content-box size of an element, kept current with a ResizeObserver. */
export function useElementSize(element: HTMLElement | null | undefined) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null
  );
  useLayoutEffect(() => {
    if (!element) {
      setSize(null);
      return;
    }
    const measure = () => {
      const width = element.clientWidth;
      const height = element.clientHeight;
      setSize((prev) =>
        prev && prev.width === width && prev.height === height
          ? prev
          : { width, height }
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(element);
    return () => ro.disconnect();
  }, [element]);
  return size;
}

/**
 * Geometry shared by both plugins: where the plot sits inside the GL canvas,
 * and where the mask texture sits. `origin` is the canvas's top-left in
 * client px; `plot` is the plot (or svg) rect in client px.
 */
export function placeInCanvas(
  origin: { x: number; y: number },
  plot: { left: number; top: number },
  plotSize: { width: number; height: number },
  bleed: number
) {
  const plotX = plot.left - origin.x;
  const plotY = plot.top - origin.y;
  return {
    plotX,
    plotY,
    maskRect: [
      plotX - bleed,
      plotY - bleed,
      plotSize.width + bleed * 2,
      plotSize.height + bleed * 2,
    ] as [number, number, number, number],
  };
}

/**
 * Chart UI the effect leaves alone: the tooltip panel and the axis pills.
 * The panel is measured on its *surface* — the element that carries the
 * border radius and the entrance scale / slide / size tween — not on the
 * outer positioning box, whose layout rect ignores those transforms.
 */
const KEEP_SELECTOR =
  '[data-slot="tooltip-panel-surface"], [data-slot="date-pill"], [data-shader-keep]';
const KEEP_FALLBACK_RADIUS = 12;

/** Opacity of an element times its ancestors' up to (not incl.) `root`. */
function chainOpacity(el: Element, root: Element) {
  let opacity = 1;
  let node: Element | null = el;
  while (node && node !== root) {
    const o = Number.parseFloat(getComputedStyle(node).opacity);
    if (Number.isFinite(o)) {
      opacity *= o;
    }
    node = node.parentElement;
  }
  return opacity;
}

/**
 * Visible chart UI under `root` the shader should neither light nor bend, in
 * canvas CSS px: `rects` flat [x, y, w, h, …] and `shapes` flat
 * [radius, strength, …] (at most 4). Exact boxes, no padding: anything
 * outside the element (its soft CSS shadow) is left to the browser.
 */
export function collectKeepRects(
  root: Element | null | undefined,
  origin: { x: number; y: number }
) {
  const rects: number[] = [];
  const shapes: number[] = [];
  if (!root) {
    return { rects, shapes };
  }
  for (const el of root.querySelectorAll<HTMLElement>(KEEP_SELECTOR)) {
    const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) {
      continue;
    }
    const strength = chainOpacity(el, root);
    if (strength < 0.01) {
      continue;
    }
    const style = getComputedStyle(el);
    const raw = Number.parseFloat(style.borderTopLeftRadius);
    // Transforms (entrance scale, size tween) shrink the radius with the box.
    const scale = Math.min(
      el.offsetWidth > 0 ? r.width / el.offsetWidth : 1,
      el.offsetHeight > 0 ? r.height / el.offsetHeight : 1
    );
    const radius = Number.isFinite(raw) ? raw * scale : KEEP_FALLBACK_RADIUS;
    rects.push(r.left - origin.x, r.top - origin.y, r.width, r.height);
    shapes.push(radius, Math.min(1, strength));
    if (rects.length >= 16) {
      break;
    }
  }
  return { rects, shapes };
}

/** What the effect may touch besides the marks. Default: marks only. */
export interface ShaderRevealAffect {
  /** Light and (capture) bend the grid lines. Default false. */
  grid?: boolean;
  /** Capture: bend the plot background, labels and empty space. Default false. */
  background?: boolean;
  /** Light and (capture) bend the tooltip crosshair line. Default false. */
  crosshair?: boolean;
}

export function resolveAffect(affect: ShaderRevealAffect | undefined) {
  return {
    grid: affect?.grid ?? false,
    background: affect?.background ?? false,
    crosshair: affect?.crosshair ?? false,
  };
}

const GRID_SELECTOR = ".chart-grid, [data-shader-grid]";
const CROSSHAIR_SELECTOR =
  '[data-slot="tooltip-crosshair"], [data-shader-crosshair]';
const POINTS_SPLIT = /[\s,]+/;
const EXCLUDE_SHAPES = "line, path, rect, polyline, polygon";
const EXCLUDE_SKIP = "defs, mask, clipPath, pattern, linearGradient";

function excludePath(el: SVGGraphicsElement): Path2D | null {
  const num = (name: string) =>
    Number.parseFloat(el.getAttribute(name) ?? "0") || 0;
  const tag = el.tagName.toLowerCase();
  const p = new Path2D();
  if (tag === "line") {
    p.moveTo(num("x1"), num("y1"));
    p.lineTo(num("x2"), num("y2"));
    return p;
  }
  if (tag === "rect") {
    const w = num("width");
    const h = num("height");
    if (w <= 0 || h <= 0) {
      return null;
    }
    p.rect(num("x"), num("y"), w, h);
    return p;
  }
  if (tag === "path") {
    const d = el.getAttribute("d");
    return d ? new Path2D(d) : null;
  }
  const pts = (el.getAttribute("points") ?? "")
    .trim()
    .split(POINTS_SPLIT)
    .map(Number);
  if (pts.length < 4) {
    return null;
  }
  p.moveTo(pts[0] ?? 0, pts[1] ?? 0);
  for (let i = 2; i < pts.length; i += 2) {
    p.lineTo(pts[i] ?? 0, pts[i + 1] ?? 0);
  }
  if (tag === "polygon") {
    p.closePath();
  }
  return p;
}

/** The grid / crosshair shapes under `root` the effect must leave alone. */
function excludeShapes(root: Element, grid: boolean, crosshair: boolean) {
  const selectors = [
    grid ? GRID_SELECTOR : "",
    crosshair ? CROSSHAIR_SELECTOR : "",
  ].filter(Boolean);
  const shapes: SVGGraphicsElement[] = [];
  for (const group of root.querySelectorAll(selectors.join(", "))) {
    if (group instanceof SVGGraphicsElement && group.matches(EXCLUDE_SHAPES)) {
      shapes.push(group);
    }
    for (const el of group.querySelectorAll<SVGGraphicsElement>(
      EXCLUDE_SHAPES
    )) {
      if (!el.closest(EXCLUDE_SKIP)) {
        shapes.push(el);
      }
    }
  }
  return shapes;
}

const NO_FILL = new Set(["none", "transparent", "rgba(0, 0, 0, 0)", ""]);
const URL_ID = /url\(["']?#([^)"']+)["']?\)/;
const DASH_SPLIT = /[\s,]+/;

/**
 * Paint for one channel pair: R = coverage (hold the pixel still), G =
 * coverage × the element's real alpha (how much it hides the light behind
 * it). Solid colours give a flat alpha; a `url(#gradient)` paint (the faded
 * crosshair) becomes the same gradient in alpha, so faded ends stay lit.
 */
function excludePaint(
  ctx: CanvasRenderingContext2D,
  el: SVGGraphicsElement,
  paint: string,
  alpha: number
): string | CanvasGradient {
  const flat = (a: number) =>
    `rgb(255, ${Math.round(255 * Math.max(0, Math.min(1, a)))}, 0)`;
  const id = paint.match(URL_ID)?.[1];
  if (!id) {
    return flat(alpha * colorAlpha(paint));
  }
  const grad = el.ownerSVGElement?.querySelector(`#${CSS.escape(id)}`);
  if (!(grad && grad.tagName.toLowerCase() === "lineargradient")) {
    return flat(alpha);
  }
  const frac = (name: string, fallback: number) => {
    const raw = grad.getAttribute(name);
    if (raw === null) {
      return fallback;
    }
    const n = Number.parseFloat(raw);
    return raw.trim().endsWith("%") ? n / 100 : n;
  };
  const box = el.getBBox();
  const g = ctx.createLinearGradient(
    box.x + frac("x1", 0) * box.width,
    box.y + frac("y1", 0) * box.height,
    box.x + frac("x2", 1) * box.width,
    box.y + frac("y2", 0) * box.height
  );
  for (const stop of grad.querySelectorAll("stop")) {
    const st = getComputedStyle(stop);
    const raw = stop.getAttribute("offset") ?? "0";
    const o = raw.trim().endsWith("%")
      ? Number.parseFloat(raw) / 100
      : Number.parseFloat(raw) || 0;
    const so = Number.parseFloat(st.stopOpacity);
    const a = alpha * (Number.isFinite(so) ? so : 1) * colorAlpha(st.stopColor);
    g.addColorStop(Math.max(0, Math.min(1, o)), flat(a));
  }
  return g;
}

function paintExcludeShape(
  ctx: CanvasRenderingContext2D,
  el: SVGGraphicsElement,
  root: Element,
  origin: { x: number; y: number },
  scale: number
) {
  const screen = el.getScreenCTM();
  const path = excludePath(el);
  if (!(screen && path)) {
    return;
  }
  const style = getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") {
    return;
  }
  const opacity = chainOpacity(el, root);
  if (opacity < 0.01) {
    return;
  }
  ctx.setTransform(
    new DOMMatrix([
      scale,
      0,
      0,
      scale,
      -origin.x * scale,
      -origin.y * scale,
    ]).multiply(screen)
  );
  if (el.tagName.toLowerCase() !== "line" && !NO_FILL.has(style.fill)) {
    const fo = Number.parseFloat(style.fillOpacity);
    ctx.fillStyle = excludePaint(
      ctx,
      el,
      style.fill,
      opacity * (Number.isFinite(fo) ? fo : 1)
    );
    ctx.fill(path);
  }
  if (!NO_FILL.has(style.stroke)) {
    const so = Number.parseFloat(style.strokeOpacity);
    ctx.strokeStyle = excludePaint(
      ctx,
      el,
      style.stroke,
      opacity * (Number.isFinite(so) ? so : 1)
    );
    // Exactly the line's own width and dashes: no halo round it.
    ctx.lineWidth = Number.parseFloat(style.strokeWidth) || 1;
    const dash =
      style.strokeDasharray && style.strokeDasharray !== "none"
        ? style.strokeDasharray
            .split(DASH_SPLIT)
            .map((d) => Number.parseFloat(d))
            .filter((d) => Number.isFinite(d))
        : [];
    ctx.setLineDash(dash);
    ctx.stroke(path);
    ctx.setLineDash([]);
  }
}

/**
 * Exclude mask: grid lines and/or the crosshair under `root`, over the GL
 * canvas at `scale` texels per CSS px (the canvas DPR, so a 1px line stays
 * 1px). R = coverage, G = coverage × the line's own alpha. Only repaints
 * (`changed`) when the geometry moved.
 */
export function paintExcludeMask({
  ctx,
  root,
  origin,
  width,
  height,
  scale,
  grid,
  crosshair,
  lastKey,
}: {
  ctx: CanvasRenderingContext2D;
  root: Element;
  origin: { x: number; y: number };
  width: number;
  height: number;
  scale: number;
  grid: boolean;
  crosshair: boolean;
  lastKey: string;
}): { key: string; changed: boolean } {
  const shapes = excludeShapes(root, grid, crosshair);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  let key = `${grid}${crosshair}${w}x${h}:${origin.x.toFixed(1)},${origin.y.toFixed(1)}`;
  for (const el of shapes) {
    const b = el.getBoundingClientRect();
    key += `|${b.left.toFixed(1)},${b.top.toFixed(1)},${b.width.toFixed(1)},${b.height.toFixed(1)}`;
  }
  if (key === lastKey) {
    return { key, changed: false };
  }
  if (ctx.canvas.width !== w || ctx.canvas.height !== h) {
    ctx.canvas.width = w;
    ctx.canvas.height = h;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);
  ctx.lineCap = "butt";
  for (const el of shapes) {
    paintExcludeShape(ctx, el, root, origin, scale);
  }
  return { key, changed: true };
}

export interface ExcludeState {
  ctx: CanvasRenderingContext2D | null;
  key: string;
}

/**
 * Keep the renderer's exclude texture in step with the grid / crosshair the
 * effect must not touch (per `affect`). Returns the texture's rect in canvas
 * CSS px, or null when nothing is excluded.
 */
export function syncExcludeMask(
  state: ExcludeState,
  renderer: { setExclude: (source: TexImageSource) => void },
  {
    root,
    origin,
    width,
    height,
    scale = 1,
    affect,
  }: {
    root: Element;
    origin: { x: number; y: number };
    width: number;
    height: number;
    /** Texels per CSS px — pass the canvas DPR. */
    scale?: number;
    affect: ReturnType<typeof resolveAffect>;
  }
): [number, number, number, number] | null {
  const grid = !affect.grid;
  const crosshair = !affect.crosshair;
  if (!(grid || crosshair)) {
    return null;
  }
  state.ctx ??= document.createElement("canvas").getContext("2d");
  if (!state.ctx) {
    return null;
  }
  const { key, changed } = paintExcludeMask({
    ctx: state.ctx,
    root,
    origin,
    width,
    height,
    scale,
    grid,
    crosshair,
    lastKey: state.key,
  });
  state.key = key;
  if (changed) {
    renderer.setExclude(state.ctx.canvas);
  }
  return [
    0,
    0,
    state.ctx.canvas.width / scale,
    state.ctx.canvas.height / scale,
  ];
}

/**
 * A box-shaped hover anchor that glides like the hover dot, tagged with the
 * mark / series id it belongs to and how it lights (see `hoverTags`).
 */
export interface GlideBox {
  a: Glide;
  b: Glide;
  /** [id, mode]: mode 0 = pool, 1 = point on series `id`'s line, 2 = whole mark `id`. */
  tag: [number, number];
}

/** A hover target: box [x0, y0, x1, y1] plus optional [id, mode]. */
export type HoverTarget =
  | [number, number, number, number]
  | [number, number, number, number, number, number];

export const MAX_HOVER_ANCHORS = 8;

export function makeGlideBoxes(): GlideBox[] {
  return Array.from({ length: MAX_HOVER_ANCHORS }, () => ({
    a: { x: 0, y: 0, live: false },
    b: { x: 0, y: 0, live: false },
    tag: [0, 0] as [number, number],
  }));
}

/** The live slots, as targets that hold them where they are (fading out). */
export function heldTargets(slots: GlideBox[]) {
  return slots.map((s) =>
    s.a.live ? [s.a.x, s.a.y, s.b.x, s.b.y, s.tag[0], s.tag[1]] : undefined
  ) as HoverTarget[];
}

/**
 * Step each slot toward its target box (plot or client px); slots without a
 * target let go. Returns the live boxes (flat, offset by `(dx, dy)` into
 * canvas px) and their tags (flat [id, mode, …]) in the same order.
 */
export function stepGlideBoxes(
  slots: GlideBox[],
  targets: (HoverTarget | undefined)[],
  dt: number,
  dx: number,
  dy: number
) {
  const boxes: number[] = [];
  const tags: number[] = [];
  for (let i = 0; i < slots.length; i++) {
    const slot = slots[i];
    const t = targets[i];
    if (!slot) {
      continue;
    }
    if (!t) {
      slot.a.live = false;
      slot.b.live = false;
      continue;
    }
    // A different mark: jump, don't glide across the neighbours.
    const tag: [number, number] = [t[4] ?? 0, t[5] ?? 0];
    if (tag[1] === 2 && tag[0] !== slot.tag[0]) {
      slot.a.live = false;
      slot.b.live = false;
    }
    slot.tag = tag;
    stepGlide(slot.a, t[0], t[1], dt);
    stepGlide(slot.b, t[2], t[3], dt);
    boxes.push(slot.a.x + dx, slot.a.y + dy, slot.b.x + dx, slot.b.y + dy);
    tags.push(tag[0], tag[1]);
  }
  return { boxes, tags };
}

/**
 * A point that glides after a target, like the tooltip's spring dot: jumps
 * when it has nothing to glide from, else eases with a short time constant.
 */
export interface Glide {
  x: number;
  y: number;
  live: boolean;
}

const GLIDE_S = 0.07;

export function stepGlide(g: Glide, x: number, y: number, dt: number) {
  if (!g.live) {
    g.x = x;
    g.y = y;
    g.live = true;
    return;
  }
  const k = 1 - Math.exp(-dt / GLIDE_S);
  g.x += (x - g.x) * k;
  g.y += (y - g.y) * k;
}
