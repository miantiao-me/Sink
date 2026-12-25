"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useChartHoverStore, useChartStable } from "../chart-context";
import { paintDomMask } from "./dom-mask";
import { resolveFx } from "./effect-params";
import type { AnyShaderRevealEffect, ShaderRevealEffect } from "./effects";
import {
  currentDpr,
  easeOutCubic,
  resolveCssColor,
  resolvePalette,
  resolveShaderMode,
  SHADER_REVEAL_DEFAULTS,
  type ShaderRevealLightProps,
} from "./light";
import {
  dustOnlyAmount,
  particlesAlive,
  useLiveVisibility,
  useSeriesStrokeFade,
} from "./particles-life";
import { idColor, paintSeriesColorMap, paintSeriesMask } from "./series-mask";
import {
  createShaderRevealRenderer,
  type ShaderRevealRenderer,
} from "./shader-reveal-gl";
import { useShaderStage } from "./shader-stage";
import {
  collectKeepRects,
  type ExcludeState,
  type HoverTarget,
  heldTargets,
  makeGlideBoxes,
  placeInCanvas,
  resolveAffect,
  stepGlideBoxes,
  stepPresence,
  syncExcludeMask,
  useElementSize,
  usePointerPresence,
} from "./surface";
import { SurfaceCanvas, stripUndefined } from "./surface-canvas";
import { useRevealFront } from "./use-reveal-front";

/**
 * Shader reveal for cartesian (area / line) charts — drop in as a child:
 *
 *   <AreaChart data={data}>
 *     <Area dataKey="value" />
 *     <ChartShaderReveal palette="siri" />
 *   </AreaChart>
 *
 * The "sweep" driver: the front replays the chart's own clip-reveal tween,
 * so the light sits exactly on the clip edge. The shape comes from the series
 * data in context (`paintSeriesMask`), not the DOM. For any other chart, use
 * `<ShaderReveal />`, which reads the live SVG instead.
 *
 * After the reveal the effect stays asleep until the pointer comes near —
 * then it wakes in a pool round the cursor. Inside a `<ShaderStage>` on a
 * browser with html-in-canvas, it also bends the chart's real pixels.
 */
export interface ChartShaderRevealProps<
  E extends AnyShaderRevealEffect = ShaderRevealEffect,
> extends ShaderRevealLightProps<E> {
  /** Paint the fill channel. Default true (set false on line charts). */
  fill?: boolean;
  /**
   * Where the shape comes from. `"series"` (default) rasterises the series
   * data — clean and cheap. `"dom"` reads the live SVG each frame, so styled
   * fills like dither light pixel by pixel. Timing is the sweep either way.
   */
  shape?: "series" | "dom";
  /**
   * Draw one frozen, lit frame instead of animating, for screenshots and
   * Open Graph cards: the front sits at this fraction of the plot (`true` =
   * 0.9) with the afterglow spread across it. No reveal, hover or loop, and
   * it draws under reduced motion too.
   */
  still?: boolean | number;
}

/** `still={true}`: front near the right edge, the line lit behind it. */
const STILL_FRONT = 0.9;
/** Fixed shader clock for still frames, so every capture matches. */
const STILL_TIME = 2.4;

/** Matches `SERIES_CLIP_EDGE_BLEED` in the time-series shell. */
const CLIP_PADDING = 24;

/**
 * Accepts the lab-only effects too. The public export (`./index.ts`) narrows
 * `effect` to `ShaderRevealEffect`.
 */
export function ChartShaderReveal(
  props: ChartShaderRevealProps<AnyShaderRevealEffect>
) {
  const { fill = true, shape = "series", still: stillProp } = props;
  let still: number | null = null;
  if (typeof stillProp === "number") {
    still = Math.min(1, Math.max(0, stillProp));
  } else if (stillProp) {
    still = STILL_FRONT;
  }
  const light = { ...SHADER_REVEAL_DEFAULTS, ...stripUndefined(props) };
  const { bleed } = light;

  const {
    containerRef,
    margin,
    innerWidth,
    innerHeight,
    renderData,
    lines,
    xScale,
    yScale,
    yScales,
    xAccessor,
    chartPhase,
    revealEpoch,
    enterTransition,
    animationDuration,
    xDomain,
  } = useChartStable();
  const reducedMotion = Boolean(useReducedMotion());

  const [host, setHost] = useState<HTMLDivElement | null>(null);
  useEffect(() => setHost(containerRef.current), [containerRef]);

  // Capture mode: inside a stage that can draw the chart into a canvas.
  const stage = useShaderStage();
  const [glFailed, setGlFailed] = useState(false);
  // Overlay unless the policy (`mode`) asks to move the chart's own pixels.
  const capturing = Boolean(
    still === null &&
      resolveShaderMode(light) === "capture" &&
      stage?.supported &&
      stage.stage &&
      !glFailed
  );
  const stageSize = useElementSize(capturing ? stage?.stage : null);

  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [renderer, setRenderer] = useState<ShaderRevealRenderer | null>(null);
  const rendererRef = useRef<ShaderRevealRenderer | null>(null);
  const maskCanvas = useRef<HTMLCanvasElement | null>(null);
  const colorCanvas = useRef<HTMLCanvasElement | null>(null);
  const idCanvas = useRef<HTMLCanvasElement | null>(null);
  const exclude = useRef<ExcludeState>({ ctx: null, key: "" });
  const sceneReady = useRef(false);
  const rafRef = useRef(0);
  const lastFrame = useRef(performance.now());
  const mountedAt = useRef(performance.now());
  const dpr = currentDpr();

  const firstStroke = lines[0]?.stroke;
  const paletteKey = JSON.stringify(light.palette);
  const palette = useMemo(
    () => resolvePalette(light.palette, firstStroke, host),
    [paletteKey, firstStroke, host]
  );

  // Everything the frame loop reads, refreshed each render without restarting it.
  const affect = resolveAffect(light.affect);
  const seriesPalette = light.palette === "series";
  const snapshot = {
    ...light,
    affect,
    seriesPalette,
    innerWidth,
    innerHeight,
    dpr,
    palette,
    shape,
    margin,
    capturing,
    chartPhase,
    still,
  };
  const live = useRef(snapshot);
  live.current = snapshot;

  const frameRef = useRef<() => void>(() => undefined);
  const startLoop = () => {
    if (!rafRef.current) {
      lastFrame.current = performance.now();
      rafRef.current = requestAnimationFrame(() => frameRef.current());
    }
  };

  const reveal = useRevealFront({
    chartPhase,
    revealEpoch,
    enterTransition,
    animationDuration,
    disabled: reducedMotion || still !== null,
    onStart: startLoop,
  });

  const pointer = usePointerPresence(
    host,
    light.hover && !reducedMotion && still === null,
    startLoop
  );

  // Particles stay drawn after the reveal; they pause offscreen / tab hidden.
  const visible = useLiveVisibility(host, startLoop);
  useSeriesStrokeFade(host, dustOnlyAmount(light.effect, light.fx));

  // Hover follows the data, not the cursor: the effect sits on every series'
  // point at the hovered index (the hover dots), each gliding between points.
  const hoverStore = useChartHoverStore();
  const anchors = useRef(makeGlideBoxes());
  useEffect(() => {
    if (!hoverStore) {
      return;
    }
    return hoverStore.subscribe(startLoop);
  }, [hoverStore]);

  // DOM shape source: the chart's own svg, read in plot space (+ bleed).
  const paintLiveMask = (r: ShaderRevealRenderer, v: typeof live.current) => {
    const svg = host?.querySelector("svg");
    if (!svg) {
      return;
    }
    maskCanvas.current ??= document.createElement("canvas");
    const mc = maskCanvas.current;
    const w = Math.max(1, Math.round((v.innerWidth + v.bleed * 2) * v.dpr));
    const h = Math.max(1, Math.round((v.innerHeight + v.bleed * 2) * v.dpr));
    if (mc.width !== w || mc.height !== h) {
      mc.width = w;
      mc.height = h;
    }
    const ctx = mc.getContext("2d");
    if (!ctx) {
      return;
    }
    const rect = svg.getBoundingClientRect();
    paintDomMask({
      ctx,
      svg,
      originX: rect.left + v.margin.left - v.bleed,
      originY: rect.top + v.margin.top - v.bleed,
      scale: v.dpr,
    });
    r.setMask(mc);
  };

  /**
   * `still`: one frame from layout geometry alone (no getBoundingClientRect),
   * so it stays right under CSS zoom and the OG cards' 3D plane.
   */
  const renderStill = (r: ShaderRevealRenderer, v: typeof live.current) => {
    const pad = xDomain ? 0 : CLIP_PADDING;
    const width = v.innerWidth + v.bleed * 2;
    const height = v.innerHeight + v.bleed * 2;
    r.render({
      driver: "sweep",
      front: -pad + (v.still ?? STILL_FRONT) * (v.innerWidth + pad * 2),
      plotX: v.bleed,
      plotY: v.bleed,
      plotWidth: v.innerWidth,
      plotHeight: v.innerHeight,
      canvasWidth: width,
      canvasHeight: height,
      dpr: v.dpr,
      time: STILL_TIME,
      settle: 0,
      effect: v.effect,
      fx: resolveFx(v.effect, v.fx),
      maskRect: [0, 0, width, height],
      hover: [0, 0, 0],
      hoverBoxes: [],
      hoverTags: [],
      hoverRadius: v.hoverRadius,
      capture: false,
      sceneRect: [v.bleed, v.bleed, v.innerWidth, v.innerHeight],
      distort: v.distort,
      keep: [],
      keepShape: [],
      seriesPalette: v.seriesPalette,
      excludeRect: null,
      intensity: v.intensity,
      band: v.band,
      trail: Math.max(v.trail, v.innerWidth),
      wobble: v.wobble,
      wash: v.wash,
      halftone: v.halftone,
      palette: v.palette,
    });
  };

  /** Draw one frame. Returns true while there is still something moving. */
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one frame of the render loop
  const renderFrame = () => {
    const r = rendererRef.current;
    if (!(r && host && canvas)) {
      return false;
    }
    const v = live.current;
    if (v.still !== null) {
      if (v.shape === "dom") {
        paintLiveMask(r, v);
      }
      renderStill(r, v);
      return false;
    }
    const s = reveal.current;
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastFrame.current) / 1000);
    lastFrame.current = now;

    // The focus: where the crosshair meets each active series' line (slot i
    // = series i, id i + 1 in the id map). Mode 1 lights that series' stroke
    // only, falling off along it — not its fill, not the other series.
    const tip = hoverStore?.getSnapshot().tooltipData ?? null;
    const hb = host.getBoundingClientRect();
    const targets: HoverTarget[] = [];
    if (tip && v.hover) {
      lines.slice(0, anchors.current.length).forEach((line, i) => {
        const y =
          tip.yPositions[line.dataKey] ??
          (line.plotKey ? tip.yPositions[line.plotKey] : undefined);
        const x = tip.xPositions?.[line.dataKey] ?? tip.x;
        if (typeof y === "number" && Number.isFinite(y)) {
          targets[i] = [x, y, x, y, i + 1, 1];
        }
      });
    }
    const hasTarget = targets.some(Boolean);
    const hovering = stepPresence(pointer.current, dt, hasTarget);
    const revealing = s.startedAt !== null;
    if (v.shape === "dom" && (revealing || hovering)) {
      paintLiveMask(r, v);
    }

    let settle = 1;
    if (revealing) {
      settle =
        s.doneAt === null
          ? 0
          : easeOutCubic(Math.min(1, (now - s.doneAt) / Math.max(1, v.linger)));
    }
    // Clip-reveal geometry: the rect grows from -pad to width + pad.
    const pad = xDomain ? 0 : CLIP_PADDING;
    const front = -pad + s.progress * (v.innerWidth + pad * 2);

    // Lay the plot and mask out in canvas space — over the plot itself, or
    // over the whole stage when capturing.
    const c = canvas.getBoundingClientRect();
    const h = hb;
    const origin = { x: c.left, y: c.top };
    const { plotX, plotY, maskRect } = placeInCanvas(
      origin,
      {
        left: h.left + host.clientLeft + v.margin.left,
        top: h.top + host.clientTop + v.margin.top,
      },
      { width: v.innerWidth, height: v.innerHeight },
      v.bleed
    );
    const capture = v.capturing && sceneReady.current;
    const uiRoot = capture ? (stage?.stage ?? host) : host;
    const keep = collectKeepRects(uiRoot, origin);
    // Pointer gone but the pool still fading: hold the anchors where they are.
    const held =
      !hasTarget && hovering ? heldTargets(anchors.current) : targets;
    const { boxes: hoverBoxes, tags: hoverTags } = stepGlideBoxes(
      anchors.current,
      held,
      dt,
      plotX,
      plotY
    );
    const excludeRect = syncExcludeMask(exclude.current, r, {
      root: uiRoot,
      origin,
      width: c.width,
      height: c.height,
      scale: v.dpr,
      affect: v.affect,
    });

    r.render({
      driver: "sweep",
      front,
      plotX,
      plotY,
      plotWidth: v.innerWidth,
      plotHeight: v.innerHeight,
      canvasWidth: c.width,
      canvasHeight: c.height,
      dpr: v.dpr,
      time: (now - mountedAt.current) / 1000,
      settle,
      effect: v.effect,
      fx: resolveFx(v.effect, v.fx),
      maskRect,
      hover: [hoverBoxes[0] ?? 0, hoverBoxes[1] ?? 0, pointer.current.presence],
      hoverBoxes,
      hoverTags,
      hoverRadius: v.hoverRadius,
      capture,
      sceneRect: [
        v.bleed,
        v.bleed,
        c.width - v.bleed * 2,
        c.height - v.bleed * 2,
      ],
      distort: v.distort,
      keep: keep.rects,
      keepShape: keep.shapes,
      bendBackground: v.affect.background,
      seriesPalette: v.seriesPalette,
      excludeRect,
      intensity: v.intensity,
      band: v.band,
      trail: v.trail,
      wobble: v.wobble,
      wash: v.wash,
      halftone: v.halftone,
      palette: v.palette,
    });

    if (settle >= 1 && !hovering) {
      // Particles: the series is the dust, so leave it up and keep it
      // twinkling while it can be seen (a still frame on reduced motion).
      if (particlesAlive(v.effect, v.chartPhase)) {
        return !reducedMotion && visible.current.live;
      }
      // Capturing, the canvas *is* the chart: leave the last (plain) frame up.
      if (!capture) {
        r.clear();
      }
      return false;
    }
    return true;
  };

  frameRef.current = () => {
    rafRef.current = 0;
    if (renderFrame()) {
      startLoop();
    }
  };

  // GL context lives as long as the canvas element (it moves when capture flips).
  useEffect(() => {
    if (!canvas) {
      return;
    }
    let created: ShaderRevealRenderer | null = null;
    try {
      created = createShaderRevealRenderer(canvas);
    } catch (error) {
      console.warn(error);
      setGlFailed(true);
    }
    rendererRef.current = created;
    sceneReady.current = false;
    exclude.current.key = "";
    setRenderer(created);
    if (reveal.current.startedAt !== null) {
      startLoop();
    }
    return () => {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = 0;
      created?.dispose();
      if (rendererRef.current === created) {
        rendererRef.current = null;
      }
    };
  }, [canvas]);

  // Re-evaluate on effect / phase changes: start the particles' resting loop
  // (or draw their still frame), or clear them when they no longer apply.
  useEffect(() => {
    if (renderer) {
      startLoop();
    }
  }, [renderer, light.effect, chartPhase]);

  // Capture: every new snapshot of the chart is uploaded and drawn at once,
  // in the same paint, so the bent chart never lags the real one.
  useEffect(() => {
    if (!(capturing && renderer && stage)) {
      return;
    }
    const detach = stage.attach({
      onScene: (source) => {
        renderer.setScene(source);
        sceneReady.current = true;
        if (renderFrame()) {
          startLoop();
        }
      },
    });
    return () => {
      sceneReady.current = false;
      detach();
    };
  }, [capturing, renderer, stage]);

  // Series shape source: repaint the mask when the series or plot geometry moves.
  useEffect(() => {
    if (shape === "dom" || !renderer || innerWidth <= 0 || innerHeight <= 0) {
      return;
    }
    maskCanvas.current ??= document.createElement("canvas");
    paintSeriesMask({
      canvas: maskCanvas.current,
      dpr,
      bleed,
      innerWidth,
      innerHeight,
      data: renderData,
      lines,
      xScale,
      yScale,
      yScales,
      xAccessor,
      fill,
    });
    renderer.setMask(maskCanvas.current);
  }, [
    renderer,
    dpr,
    bleed,
    innerWidth,
    innerHeight,
    renderData,
    lines,
    xScale,
    yScale,
    yScales,
    xAccessor,
    fill,
    shape,
  ]);

  // palette="series": a map of which series owns each pixel, in its colour.
  const strokeKey = lines.map((l) => l.stroke).join("|");
  useEffect(() => {
    if (!(seriesPalette && renderer && host) || innerWidth <= 0) {
      return;
    }
    colorCanvas.current ??= document.createElement("canvas");
    paintSeriesColorMap({
      canvas: colorCanvas.current,
      dpr,
      bleed,
      innerWidth,
      innerHeight,
      data: renderData,
      lines,
      xScale,
      yScale,
      yScales,
      xAccessor,
      fill,
      colors: lines.map((l) => resolveCssColor(l.stroke, host)),
    });
    renderer.setColorMap(colorCanvas.current);
  }, [
    seriesPalette,
    renderer,
    host,
    dpr,
    bleed,
    innerWidth,
    innerHeight,
    renderData,
    lines,
    strokeKey,
    xScale,
    yScale,
    yScales,
    xAccessor,
    fill,
  ]);

  // Id map: which series owns each pixel (series i = id i + 1), so hover
  // lights only the active series' own line.
  useEffect(() => {
    if (!renderer || innerWidth <= 0 || innerHeight <= 0) {
      return;
    }
    idCanvas.current ??= document.createElement("canvas");
    paintSeriesColorMap({
      canvas: idCanvas.current,
      dpr,
      bleed,
      innerWidth,
      innerHeight,
      data: renderData,
      lines,
      xScale,
      yScale,
      yScales,
      xAccessor,
      fill,
      colors: lines.map((_, i) => idColor(i)),
      base: "#000",
    });
    renderer.setIdMap(idCanvas.current);
  }, [
    renderer,
    dpr,
    bleed,
    innerWidth,
    innerHeight,
    renderData,
    lines,
    xScale,
    yScale,
    yScales,
    xAccessor,
    fill,
  ]);

  // Still frame: redraw once the masks above are in (they run first).
  useEffect(() => {
    if (still !== null && renderer) {
      renderFrame();
    }
  });

  if (!host || innerWidth <= 0 || innerHeight <= 0) {
    return null;
  }

  // Capture: cover the whole stage (+ bleed) and show chart + light, unblended.
  if (capturing && stage?.stage) {
    if (!stageSize) {
      return null;
    }
    const w = stageSize.width + bleed * 2;
    const h = stageSize.height + bleed * 2;
    return createPortal(
      <SurfaceCanvas
        blend="normal"
        dpr={dpr}
        height={h}
        left={-bleed}
        onCanvas={setCanvas}
        slot="chart-shader-reveal"
        top={-bleed}
        width={w}
      />,
      stage.stage
    );
  }

  return createPortal(
    <SurfaceCanvas
      blend={light.blend}
      dpr={dpr}
      height={innerHeight + bleed * 2}
      left={margin.left - bleed}
      onCanvas={setCanvas}
      slot="chart-shader-reveal"
      top={margin.top - bleed}
      width={innerWidth + bleed * 2}
    />,
    host
  );
}
