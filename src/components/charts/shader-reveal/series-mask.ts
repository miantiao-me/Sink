import type { ScaleLinear, ScaleTime } from "d3-scale";
import { area, type CurveFactory, curveMonotoneX, line } from "d3-shape";
import type { LineConfig } from "../chart-context";

/**
 * Rasterises a cartesian chart's series into the mask the shader reads:
 * R = line core, G = soft glow round the line, B = area fill.
 *
 * Channels are painted with `lighter` (additive per channel) onto opaque
 * black, so each one is independent and alpha stays 1 for a clean upload.
 * This is the "shape source" half of the plugin: another chart type only
 * needs its own rasteriser with the same channel contract.
 */
export interface SeriesMaskInput {
  canvas: HTMLCanvasElement | OffscreenCanvas;
  dpr: number;
  bleed: number;
  innerWidth: number;
  innerHeight: number;
  data: Record<string, unknown>[];
  lines: LineConfig[];
  xScale: ScaleTime<number, number>;
  yScales: Record<string, ScaleLinear<number, number>>;
  yScale: ScaleLinear<number, number>;
  xAccessor: (d: Record<string, unknown>) => Date;
  /** Whether to paint the area channel (false for line charts). */
  fill: boolean;
  curve?: CurveFactory;
  /** Radius of the line glow, CSS px. */
  glowRadius?: number;
}

let canvasFilter: boolean | undefined;

/** Whether 2D canvas `filter` works (not in Safari). Probed once, lazily. */
function supportsCanvasFilter() {
  if (canvasFilter !== undefined) {
    return canvasFilter;
  }
  if (typeof document === "undefined") {
    return false;
  }
  const ctx = document.createElement("canvas").getContext("2d");
  canvasFilter = Boolean(ctx && "filter" in ctx);
  if (ctx && canvasFilter) {
    ctx.filter = "blur(2px)";
    canvasFilter = ctx.filter === "blur(2px)";
  }
  return canvasFilter;
}

export function paintSeriesMask({
  canvas,
  dpr,
  bleed,
  innerWidth,
  innerHeight,
  data,
  lines,
  xScale,
  yScales,
  yScale,
  xAccessor,
  fill,
  curve = curveMonotoneX,
  glowRadius = 10,
}: SeriesMaskInput) {
  const width = Math.max(1, Math.round((innerWidth + bleed * 2) * dpr));
  const height = Math.max(1, Math.round((innerHeight + bleed * 2) * dpr));
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!ctx) {
    return;
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(dpr, 0, 0, dpr, bleed * dpr, bleed * dpr);
  ctx.globalCompositeOperation = "lighter";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const x = (d: Record<string, unknown>) => xScale(xAccessor(d));

  for (const series of lines) {
    const ys = yScales[String(series.yAxisId ?? "left")] ?? yScale;
    const key = series.plotKey ?? series.dataKey;
    const defined = (d: Record<string, unknown>) =>
      typeof d[key] === "number" && Number.isFinite(d[key]);
    const y = (d: Record<string, unknown>) => ys(d[key] as number);
    const baseline = ys.range()[0] ?? innerHeight;
    const y0 = series.baseKey
      ? (d: Record<string, unknown>) =>
          ys(d[series.baseKey as string] as number)
      : () => baseline;

    if (fill) {
      ctx.beginPath();
      area<Record<string, unknown>>()
        .x(x)
        .y0(y0)
        .y1(y)
        .defined(defined)
        .curve(curve)
        .context(ctx as CanvasRenderingContext2D)(data);
      ctx.fillStyle = "rgb(0,0,255)";
      ctx.fill();
    }

    const tracePath = () => {
      ctx.beginPath();
      line<Record<string, unknown>>()
        .x(x)
        .y(y)
        .defined(defined)
        .curve(curve)
        .context(ctx as CanvasRenderingContext2D)(data);
    };

    // Glow: a real blur where the canvas supports it, otherwise stacked
    // strokes of falling width that add up to the same soft falloff.
    if (supportsCanvasFilter()) {
      ctx.filter = `blur(${glowRadius * 0.6}px)`;
      tracePath();
      ctx.strokeStyle = "rgb(0,255,0)";
      ctx.lineWidth = glowRadius * 0.9;
      ctx.stroke();
      ctx.filter = "none";
    } else {
      const steps = 10;
      tracePath();
      for (let i = 0; i < steps; i++) {
        ctx.strokeStyle = `rgba(0,255,0,${1 / steps})`;
        ctx.lineWidth = 2 + (glowRadius * 2 * (i + 1)) / steps;
        ctx.stroke();
      }
    }

    tracePath();
    ctx.strokeStyle = "rgb(255,0,0)";
    ctx.lineWidth = (series.strokeWidth ?? 2) + 0.5;
    ctx.stroke();
  }
}

/**
 * For `palette="series"`: an opaque map, aligned with the mask, of which
 * series owns each pixel, painted in that series' own colour. Layers go from
 * far to near — a wide halo round every line, then the fills, then a tight
 * halo and the line cores — so a pixel takes the colour of the line it sits
 * on, else the fill it is in, else the nearest-ish line (for plumes and
 * sparks that leave the shape). `colors[i]` is series i's canvas colour.
 */
export function paintSeriesColorMap({
  canvas,
  dpr,
  bleed,
  innerWidth,
  innerHeight,
  data,
  lines,
  xScale,
  yScales,
  yScale,
  xAccessor,
  fill,
  colors,
  base,
  curve = curveMonotoneX,
}: SeriesMaskInput & {
  colors: string[];
  /** Colour where no series is near. Default: the first series'. */
  base?: string;
}) {
  const width = Math.max(1, Math.round((innerWidth + bleed * 2) * dpr));
  const height = Math.max(1, Math.round((innerHeight + bleed * 2) * dpr));
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d") as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!ctx) {
    return;
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalCompositeOperation = "source-over";
  ctx.filter = "none";
  ctx.fillStyle = base ?? colors[0] ?? "#fff";
  ctx.fillRect(0, 0, width, height);
  ctx.setTransform(dpr, 0, 0, dpr, bleed * dpr, bleed * dpr);
  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  const x = (d: Record<string, unknown>) => xScale(xAccessor(d));
  const shapes = lines.map((series) => {
    const ys = yScales[String(series.yAxisId ?? "left")] ?? yScale;
    const key = series.plotKey ?? series.dataKey;
    const defined = (d: Record<string, unknown>) =>
      typeof d[key] === "number" && Number.isFinite(d[key]);
    const y = (d: Record<string, unknown>) => ys(d[key] as number);
    const baseline = ys.range()[0] ?? innerHeight;
    const y0 = series.baseKey
      ? (d: Record<string, unknown>) =>
          ys(d[series.baseKey as string] as number)
      : () => baseline;
    return {
      traceLine: () => {
        ctx.beginPath();
        line<Record<string, unknown>>()
          .x(x)
          .y(y)
          .defined(defined)
          .curve(curve)
          .context(ctx as CanvasRenderingContext2D)(data);
      },
      traceArea: () => {
        ctx.beginPath();
        area<Record<string, unknown>>()
          .x(x)
          .y0(y0)
          .y1(y)
          .defined(defined)
          .curve(curve)
          .context(ctx as CanvasRenderingContext2D)(data);
      },
    };
  });

  const strokeAll = (lineWidth: number) => {
    shapes.forEach((shape, i) => {
      shape.traceLine();
      ctx.strokeStyle = colors[i] ?? colors[0] ?? "#fff";
      ctx.lineWidth = lineWidth;
      ctx.stroke();
    });
  };
  strokeAll(96);
  if (fill) {
    shapes.forEach((shape, i) => {
      shape.traceArea();
      ctx.fillStyle = colors[i] ?? colors[0] ?? "#fff";
      ctx.fill();
    });
  }
  strokeAll(28);
  strokeAll(6);
}

/** Id colour for series / mark `index` in the id map (R = index + 1). */
export const idColor = (index: number) =>
  `rgb(${Math.min(255, index + 1)},0,0)`;
