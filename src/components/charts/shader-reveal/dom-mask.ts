/**
 * Chart-agnostic shape source: rasterises the chart's *live* SVG marks into
 * the shader mask (R = edge, G = glow, B = fill). Because it reads geometry
 * as it animates — bar heights mid-grow, a slice's current end angle, a
 * radar polygon opening — the heat driver can light whatever just appeared,
 * in whatever order and direction the chart reveals itself.
 *
 * Marks: by default every filled shape and every stroke ≥ 1.5px that isn't
 * inside defs / clipPath / mask / pattern, isn't transparent, and isn't text
 * or a 1px grid hairline. Pass a selector to narrow it.
 */

const POINTS_SPLIT = /[\s,]+/;
const CLIP_URL = /url\(#([^)]+)\)/;
const SHAPES = "path, rect, circle, ellipse, polygon, polyline";
const SKIP_ANCESTORS =
  "defs, clipPath, mask, pattern, marker, symbol, .chart-grid, [data-shader-reveal-anchor]";

export interface DomMaskInput {
  ctx: CanvasRenderingContext2D;
  svg: SVGSVGElement;
  /** Canvas origin in client (viewport) coordinates, CSS px. */
  originX: number;
  originY: number;
  /** Mask px per CSS px. */
  scale: number;
  marks?: string;
  glowRadius?: number;
}

function isNone(value: string) {
  return (
    value === "none" ||
    value === "transparent" ||
    value === "" ||
    value === "rgba(0, 0, 0, 0)"
  );
}

/** Product of `opacity` from the element up to the svg. */
function chainOpacity(el: Element, svg: SVGSVGElement) {
  let opacity = 1;
  let node: Element | null = el;
  while (node && node !== svg) {
    const o = Number.parseFloat(getComputedStyle(node).opacity);
    if (Number.isFinite(o)) {
      opacity *= o;
    }
    node = node.parentElement;
  }
  return opacity;
}

function shapePath(el: SVGGraphicsElement): Path2D | null {
  const tag = el.tagName.toLowerCase();
  const num = (name: string) =>
    Number.parseFloat(el.getAttribute(name) ?? "0") || 0;
  switch (tag) {
    case "path": {
      const d = el.getAttribute("d");
      return d ? new Path2D(d) : null;
    }
    case "rect": {
      const w = num("width");
      const h = num("height");
      if (w <= 0 || h <= 0) {
        return null;
      }
      const p = new Path2D();
      const r = Math.min(num("rx") || num("ry"), w / 2, h / 2);
      p.roundRect(num("x"), num("y"), w, h, r);
      return p;
    }
    case "circle": {
      const r = num("r");
      if (r <= 0) {
        return null;
      }
      const p = new Path2D();
      p.arc(num("cx"), num("cy"), r, 0, Math.PI * 2);
      return p;
    }
    case "ellipse": {
      const p = new Path2D();
      p.ellipse(num("cx"), num("cy"), num("rx"), num("ry"), 0, 0, Math.PI * 2);
      return p;
    }
    case "polygon":
    case "polyline": {
      const pts = (el.getAttribute("points") ?? "")
        .trim()
        .split(POINTS_SPLIT)
        .map(Number);
      if (pts.length < 4) {
        return null;
      }
      const p = new Path2D();
      p.moveTo(pts[0] ?? 0, pts[1] ?? 0);
      for (let i = 2; i < pts.length; i += 2) {
        p.lineTo(pts[i] ?? 0, pts[i + 1] ?? 0);
      }
      if (tag === "polygon") {
        p.closePath();
      }
      return p;
    }
    default:
      return null;
  }
}

/** Path built from a clipPath's rect / path / circle children, in its own space. */
function clipShape(clip: Element) {
  const p = new Path2D();
  for (const child of clip.children) {
    const shape = shapePath(child as SVGGraphicsElement);
    if (shape) {
      p.addPath(shape);
    }
  }
  return p;
}

/**
 * Ancestor clip paths (the cartesian reveal rect, the area-dither clip to the
 * curve). userSpaceOnUse: drawn in the referencing element's space.
 */
function applyClips(
  ctx: CanvasRenderingContext2D,
  el: Element,
  svg: SVGSVGElement,
  toCanvas: (m: DOMMatrix) => DOMMatrix
) {
  let node: Element | null = el;
  while (node && node !== svg) {
    const ref = node.getAttribute("clip-path");
    const id = ref?.match(CLIP_URL)?.[1];
    const clip = id ? svg.querySelector(`#${CSS.escape(id)}`) : null;
    const screen = (node as SVGGraphicsElement).getScreenCTM?.();
    if (clip && screen) {
      ctx.setTransform(toCanvas(screen));
      ctx.clip(clipShape(clip));
    }
    node = node.parentElement;
  }
}

const alphaCache = new Map<string, number>();
let alphaProbe: CanvasRenderingContext2D | null = null;

/** Alpha of a computed colour (tints are often `color-mix(… transparent)`). */
export function colorAlpha(color: string) {
  const cached = alphaCache.get(color);
  if (cached !== undefined) {
    return cached;
  }
  alphaProbe ??= document
    .createElement("canvas")
    .getContext("2d", { willReadFrequently: true });
  let alpha = 1;
  if (alphaProbe) {
    alphaProbe.clearRect(0, 0, 1, 1);
    alphaProbe.fillStyle = "#000";
    alphaProbe.fillStyle = color;
    alphaProbe.fillRect(0, 0, 1, 1);
    alpha = (alphaProbe.getImageData(0, 0, 1, 1).data[3] ?? 255) / 255;
  }
  alphaCache.set(color, alpha);
  return alpha;
}

/** Most tiles a pattern may repeat into before we give up and fill solid. */
const MAX_TILES = 4096;

/**
 * The cells of a dither pattern fill, laid over the shape's bbox:
 * - `objectBoundingBox` single tile (bar dither): content at the bbox origin
 * - `userSpaceOnUse` (`DitherPattern`): tiles repeated across the bbox
 * Null when it isn't a pattern or would tile too finely.
 */
function patternContent(
  el: SVGGraphicsElement,
  fill: string,
  svg: SVGSVGElement
) {
  const id = fill.match(CLIP_URL)?.[1];
  const pattern = id ? svg.querySelector(`pattern#${CSS.escape(id)}`) : null;
  if (!pattern) {
    return null;
  }
  const num = (name: string) =>
    Number.parseFloat(pattern.getAttribute(name) ?? "0") || 0;
  const content: Path2D[] = [];
  for (const child of pattern.querySelectorAll("path, rect, circle, polygon")) {
    const shape = shapePath(child as SVGGraphicsElement);
    if (shape) {
      content.push(shape);
    }
  }
  if (content.length === 0) {
    return null;
  }
  const box = el.getBBox();
  const units = pattern.getAttribute("patternUnits") ?? "objectBoundingBox";
  const out = new Path2D();
  const place = (dx: number, dy: number) => {
    const m = new DOMMatrix([1, 0, 0, 1, dx, dy]);
    for (const shape of content) {
      out.addPath(shape, m);
    }
  };

  if (units === "objectBoundingBox") {
    if (num("width") < 1 || num("height") < 1) {
      return null;
    }
    place(box.x, box.y);
    return out;
  }

  const w = num("width");
  const h = num("height");
  if (w <= 0 || h <= 0) {
    return null;
  }
  const x0 = num("x");
  const y0 = num("y");
  const i0 = Math.floor((box.x - x0) / w);
  const i1 = Math.ceil((box.x + box.width - x0) / w);
  const j0 = Math.floor((box.y - y0) / h);
  const j1 = Math.ceil((box.y + box.height - y0) / h);
  if ((i1 - i0) * (j1 - j0) > MAX_TILES) {
    return null;
  }
  for (let i = i0; i < i1; i++) {
    for (let j = j0; j < j1; j++) {
      place(x0 + i * w, y0 + j * h);
    }
  }
  return out;
}

/** Dither / pixel fills: thousands of tiny cells in one path. */
const DENSE_PATH_CHARS = 4000;

// biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one pass of per-mark style checks
export function paintDomMask({
  ctx,
  svg,
  originX,
  originY,
  scale,
  marks,
  glowRadius = 10,
}: DomMaskInput) {
  const { width, height } = ctx.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "lighter";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const toCanvas = (m: DOMMatrix) =>
    new DOMMatrix([
      scale,
      0,
      0,
      scale,
      -originX * scale,
      -originY * scale,
    ]).multiply(m);

  const elements = svg.querySelectorAll<SVGGraphicsElement>(marks ?? SHAPES);
  for (const el of elements) {
    if (el.closest(SKIP_ANCESTORS)) {
      continue;
    }
    const style = getComputedStyle(el);
    if (style.display === "none" || style.visibility === "hidden") {
      continue;
    }
    const strokeWidth = Number.parseFloat(style.strokeWidth) || 0;
    const fillOpacityRaw = Number.parseFloat(style.fillOpacity);
    const fillOpacity = Number.isFinite(fillOpacityRaw) ? fillOpacityRaw : 1;
    const isUrlFill = style.fill.startsWith("url(");
    const fillAlpha = isNone(style.fill)
      ? 0
      : fillOpacity * (isUrlFill ? 1 : colorAlpha(style.fill));
    const hasFill = fillAlpha > 0.02;
    const hasStroke =
      !isNone(style.stroke) && strokeWidth >= (marks ? 0.5 : 1.5);
    if (!(hasFill || hasStroke)) {
      continue;
    }
    // Hit areas and overlays are often drawn with fill="transparent".
    if (el.getAttribute("fill") === "transparent" && !hasStroke) {
      continue;
    }
    const opacity = chainOpacity(el, svg);
    if (opacity < 0.02) {
      continue;
    }
    const path = shapePath(el);
    const screen = el.getScreenCTM();
    if (!(path && screen)) {
      continue;
    }

    // Dither: either a huge cell path (area) or a pattern of cells (bar).
    const cells = isUrlFill ? patternContent(el, style.fill, svg) : null;
    const dense =
      cells !== null ||
      (hasFill &&
        !hasStroke &&
        el.tagName.toLowerCase() === "path" &&
        (el.getAttribute("d")?.length ?? 0) > DENSE_PATH_CHARS);

    ctx.save();
    applyClips(ctx, el, svg, toCanvas);
    ctx.setTransform(toCanvas(screen));

    if (dense) {
      // The pixels themselves carry the light: fill + a share of edge heat so
      // the front flashes them white, and a soft haze for glow.
      const ink = cells ?? path;
      if (cells) {
        ctx.clip(path);
      }
      ctx.globalAlpha = Math.min(1, opacity * fillAlpha);
      ctx.fillStyle = "rgb(150,0,255)";
      ctx.fill(ink);
      ctx.filter = `blur(${glowRadius * 0.5 * scale}px)`;
      ctx.globalAlpha = Math.min(1, opacity * fillAlpha * 0.8);
      ctx.fillStyle = "rgb(0,255,0)";
      ctx.fill(ink);
      ctx.restore();
      continue;
    }

    if (hasFill) {
      ctx.globalAlpha = Math.min(1, opacity * fillAlpha);
      ctx.fillStyle = "rgb(0,0,255)";
      ctx.fill(path);
    }
    // Faint tints don't get a rim — only marks you can actually see.
    const edgeAlpha = hasStroke ? 1 : Math.min(1, fillAlpha * 2.5);
    ctx.globalAlpha = Math.min(1, opacity * edgeAlpha);
    const edgeWidth = hasStroke ? strokeWidth + 0.5 : 1.5;
    ctx.strokeStyle = "rgb(255,0,0)";
    ctx.lineWidth = edgeWidth;
    ctx.stroke(path);
    ctx.filter = `blur(${glowRadius * 0.6 * scale}px)`;
    ctx.strokeStyle = "rgb(0,255,0)";
    ctx.lineWidth = glowRadius * 0.9;
    ctx.stroke(path);
    ctx.restore();
  }
}

/** A mark's fill / stroke, or null where paintDomMask would skip it. */
function markPaint(el: SVGGraphicsElement, svg: SVGSVGElement, marks?: string) {
  if (el.closest(SKIP_ANCESTORS)) {
    return null;
  }
  const style = getComputedStyle(el);
  if (style.display === "none" || style.visibility === "hidden") {
    return null;
  }
  const strokeWidth = Number.parseFloat(style.strokeWidth) || 0;
  const fillOpacityRaw = Number.parseFloat(style.fillOpacity);
  const fillOpacity = Number.isFinite(fillOpacityRaw) ? fillOpacityRaw : 1;
  const isUrlFill = style.fill.startsWith("url(");
  const fillAlpha = isNone(style.fill)
    ? 0
    : fillOpacity * (isUrlFill ? 1 : colorAlpha(style.fill));
  const hasFill = fillAlpha > 0.02;
  const hasStroke = !isNone(style.stroke) && strokeWidth >= (marks ? 0.5 : 1.5);
  if (!(hasFill || hasStroke)) {
    return null;
  }
  if (el.getAttribute("fill") === "transparent" && !hasStroke) {
    return null;
  }
  if (chainOpacity(el, svg) < 0.02) {
    return null;
  }
  return { style, hasFill, hasStroke, isUrlFill };
}

/** Colour of a pattern fill's first cell (dither), or null. */
function patternCellColor(fill: string, svg: SVGSVGElement) {
  const id = fill.match(CLIP_URL)?.[1];
  const cell = id
    ? svg.querySelector(
        `pattern#${CSS.escape(id)} :is(path, rect, circle, polygon)`
      )
    : null;
  const cellFill = cell ? getComputedStyle(cell).fill : "";
  return cellFill && !isNone(cellFill) && !cellFill.startsWith("url(")
    ? cellFill
    : null;
}

/**
 * The marks paintDomMask would light, in document order (last = topmost),
 * each with the colour it shows: its fill, a pattern fill's first cell
 * colour (dither), else its stroke.
 */
export function collectMarks(svg: SVGSVGElement, marks?: string) {
  const out: { el: SVGGraphicsElement; color: string | null }[] = [];
  for (const el of svg.querySelectorAll<SVGGraphicsElement>(marks ?? SHAPES)) {
    const paint = markPaint(el, svg, marks);
    if (!paint) {
      continue;
    }
    const { style, hasFill, hasStroke, isUrlFill } = paint;
    let color: string | null = null;
    if (hasFill) {
      color = isUrlFill ? patternCellColor(style.fill, svg) : style.fill;
    }
    if (!color && hasStroke) {
      color = style.stroke;
    }
    out.push({ el, color });
  }
  return out;
}

/** The topmost mark under a client-space point, or null. */
export function markAtPoint(
  list: { el: SVGGraphicsElement }[],
  clientX: number,
  clientY: number
) {
  for (let i = list.length - 1; i >= 0; i--) {
    const item = list[i];
    if (!item) {
      continue;
    }
    const el = item.el;
    const screen = el.getScreenCTM();
    if (!(screen && "isPointInFill" in el)) {
      continue;
    }
    const local = new DOMPoint(clientX, clientY).matrixTransform(
      screen.inverse()
    );
    const geom = el as unknown as SVGGeometryElement;
    if (geom.isPointInFill(local) || geom.isPointInStroke(local)) {
      return { ...item, id: Math.min(255, i + 1) };
    }
  }
  return null;
}

/**
 * Colour map for `palette="series"`: each mark painted in its own colour,
 * opaque, aligned with the mask. Wide halos first (for light that leaves the
 * shape), then the marks themselves on top.
 */
export function paintDomColorMap({
  ctx,
  svg,
  originX,
  originY,
  scale,
  marks,
  fallback,
  ids = false,
}: Omit<DomMaskInput, "glowRadius"> & {
  fallback: string;
  /**
   * Paint each mark's id instead (R = index in `collectMarks` + 1, 0 = none)
   * — the id map hover uses to light only the hovered mark.
   */
  ids?: boolean;
}) {
  const { width, height } = ctx.canvas;
  const list = collectMarks(svg, marks).map((m, i) => ({
    el: m.el,
    color: ids ? `rgb(${Math.min(255, i + 1)},0,0)` : m.color,
  }));
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
  ctx.globalAlpha = 1;
  ctx.fillStyle = ids ? "#000" : (list.find((m) => m.color)?.color ?? fallback);
  ctx.fillRect(0, 0, width, height);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const toCanvas = (m: DOMMatrix) =>
    new DOMMatrix([
      scale,
      0,
      0,
      scale,
      -originX * scale,
      -originY * scale,
    ]).multiply(m);
  for (const pass of ["halo", "mark"] as const) {
    for (const { el, color } of list) {
      const path = shapePath(el);
      const screen = el.getScreenCTM();
      if (!(path && screen && color)) {
        continue;
      }
      ctx.setTransform(toCanvas(screen));
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      if (pass === "halo") {
        // Ids: just enough to cover the mark's own edge + glow.
        ctx.lineWidth = ids ? 20 : 48;
        ctx.stroke(path);
      } else {
        ctx.fill(path);
        ctx.lineWidth = 4;
        ctx.stroke(path);
      }
    }
  }
}

/**
 * Focus mask for hover on marks (bar, slice, radar series): the hovered
 * marks' *outlines* painted like a line in the series mask — R = edge core,
 * G = glow that falls off both outward (over neighbours and empty space) and
 * inward (a softer, deeper fade into the mark), B = 0 (no fill flood). The
 * shader runs every effect once more on this, so a hovered mark emits exactly
 * as a hovered line does. Aligned with the mask, painted at device DPR.
 */
export function paintFocusMask({
  ctx,
  elements,
  originX,
  originY,
  scale,
  glowRadius = 10,
  inner = 26,
}: {
  ctx: CanvasRenderingContext2D;
  elements: SVGGraphicsElement[];
  originX: number;
  originY: number;
  scale: number;
  /** The outline's glow, CSS px — as the line mask's. */
  glowRadius?: number;
  /** How far the soft inner falloff reaches into the mark, CSS px. */
  inner?: number;
}) {
  const { width, height } = ctx.canvas;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
  ctx.globalAlpha = 1;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  ctx.globalCompositeOperation = "lighter";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  const toCanvas = (m: DOMMatrix) =>
    new DOMMatrix([
      scale,
      0,
      0,
      scale,
      -originX * scale,
      -originY * scale,
    ]).multiply(m);
  for (const el of elements) {
    const path = shapePath(el);
    const screen = el.getScreenCTM();
    if (!(path && screen)) {
      continue;
    }
    ctx.setTransform(toCanvas(screen));
    // Glow round the outline, both sides (same as the line mask's G).
    ctx.filter = `blur(${glowRadius * 0.6 * scale}px)`;
    ctx.strokeStyle = "rgb(0,255,0)";
    ctx.globalAlpha = 1;
    ctx.lineWidth = glowRadius * 0.9;
    ctx.stroke(path);
    // A softer, deeper falloff into the mark.
    ctx.save();
    ctx.clip(path);
    ctx.filter = `blur(${inner * 0.5 * scale}px)`;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = inner;
    ctx.stroke(path);
    ctx.restore();
    // The edge core: the "stroke" the effects ride.
    ctx.filter = "none";
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgb(255,0,0)";
    ctx.lineWidth = 2;
    ctx.stroke(path);
  }
  ctx.filter = "none";
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
}
