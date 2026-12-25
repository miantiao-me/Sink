"use client";

import { useReducedMotion } from "motion/react";
import {
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import ChartStableContext, { useChartHoverStore } from "../chart-context";
import {
  collectMarks,
  markAtPoint,
  paintDomColorMap,
  paintDomMask,
  paintFocusMask,
} from "./dom-mask";
import { resolveFx } from "./effect-params";
import type { AnyShaderRevealEffect, ShaderRevealEffect } from "./effects";
import {
  currentDpr,
  easeOutCubic,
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
  MAX_HOVER_ANCHORS,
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

/**
 * Chart-agnostic shader reveal — drop it into any SVG chart as a child:
 *
 *   <PieChart data={data}>
 *     {data.map((_, i) => <PieSlice index={i} key={i} />)}
 *     <ShaderReveal />
 *   </PieChart>
 *
 * It needs no chart context. It finds the chart's <svg> from where it's
 * rendered, reads the marks' live geometry every frame while they animate,
 * and lights the pixels that have just appeared (the "heat" driver). So it
 * follows each chart's own reveal — bars rising in stagger, slices sweeping,
 * a radar opening from the centre — without knowing which chart it's in.
 */
export interface ShaderRevealProps<
  E extends AnyShaderRevealEffect = ShaderRevealEffect,
> extends ShaderRevealLightProps<E> {
  /** CSS selector for the marks to light. Default: filled shapes and thick strokes. */
  marks?: string;
  /** Keep lighting changes after the reveal (data updates, hover). Default false. */
  trackChanges?: boolean;
  /**
   * Fallback colour for `palette="series"` (each mark is lit in its own
   * colour; this is used where a mark has none). Default: first mark's fill.
   */
  seriesColor?: string;
}

/** The reveal window stays open until marks have been still this long. */
const QUIET_MS = 350;
/** …but never closes before this, so staggered starts are caught. */
const MIN_WINDOW_MS = 700;
const MAX_WINDOW_MS = 8000;

/**
 * Accepts the lab-only effects too. The public export (`./index.ts`) narrows
 * `effect` to `ShaderRevealEffect`.
 */
export function ShaderReveal(props: ShaderRevealProps<AnyShaderRevealEffect>) {
  const { marks, trackChanges = false, seriesColor } = props;
  const light = { ...SHADER_REVEAL_DEFAULTS, ...stripUndefined(props) };
  const reducedMotion = Boolean(useReducedMotion());

  const anchorRef = useRef<SVGGElement>(null);
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  const [box, setBox] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  const stage = useShaderStage();
  const [glFailed, setGlFailed] = useState(false);
  // Overlay unless the policy (`mode`) asks to move the chart's own pixels.
  const capturing = Boolean(
    resolveShaderMode(light) === "capture" &&
      stage?.supported &&
      stage.stage &&
      !glFailed
  );
  const stageSize = useElementSize(capturing ? stage?.stage : null);

  const [canvas, setCanvas] = useState<HTMLCanvasElement | null>(null);
  const [renderer, setRenderer] = useState<ShaderRevealRenderer | null>(null);
  const rendererRef = useRef<ShaderRevealRenderer | null>(null);
  const maskCtx = useRef<CanvasRenderingContext2D | null>(null);
  const colorCtx = useRef<CanvasRenderingContext2D | null>(null);
  const colorPainted = useRef(false);
  // Hovered marks and their focus mask (kept while the hover fades out).
  const focusEls = useRef<SVGGraphicsElement[]>([]);
  const focusCtx = useRef<CanvasRenderingContext2D | null>(null);
  const focusKey = useRef("");
  const exclude = useRef<ExcludeState>({ ctx: null, key: "" });
  const anchors = useRef(makeGlideBoxes());
  // Cartesian charts (bar): hover snaps to an index — light that column's marks.
  const chart = useContext(ChartStableContext);
  const hoverStore = useChartHoverStore();
  const sceneReady = useRef(false);
  const rafRef = useRef(0);
  const mountedAt = useRef(performance.now());
  const lastFrame = useRef(0);
  const lastMutation = useRef(performance.now());
  const lastMaskSize = useRef("");
  const closedAt = useRef<number | null>(null);
  const dpr = currentDpr();

  useLayoutEffect(() => {
    setSvg(anchorRef.current?.ownerSVGElement ?? null);
  }, []);

  // Fallback series colour: the first filled mark.
  const [firstFill, setFirstFill] = useState<string | undefined>();
  const paletteKey = JSON.stringify(light.palette);
  const palette = useMemo(
    () => resolvePalette(light.palette, seriesColor ?? firstFill, svg),
    [paletteKey, seriesColor, firstFill, svg]
  );

  const affect = resolveAffect(light.affect);
  const seriesPalette = light.palette === "series";
  const snapshot = {
    ...light,
    palette,
    marks,
    trackChanges,
    capturing,
    dpr,
    affect,
    seriesPalette,
    margin: chart?.margin ?? null,
    chartPhase: chart?.chartPhase,
  };
  const live = useRef(snapshot);
  live.current = snapshot;

  // Keep the canvas over the svg (plus bleed), relative to its offset parent.
  useLayoutEffect(() => {
    if (!svg) {
      return;
    }
    const measure = () => {
      // The canvas is absolutely placed in the svg's parent: measure against
      // that parent if it's positioned, else against its offset parent.
      const host = svg.parentElement;
      if (!host) {
        return;
      }
      const parent =
        getComputedStyle(host).position === "static"
          ? ((host.offsetParent as HTMLElement | null) ?? host)
          : host;
      const s = svg.getBoundingClientRect();
      const p = parent.getBoundingClientRect();
      const next = {
        left: s.left - p.left - parent.clientLeft,
        top: s.top - p.top - parent.clientTop,
        width: s.width,
        height: s.height,
      };
      setBox((prev) =>
        prev &&
        prev.left === next.left &&
        prev.top === next.top &&
        prev.width === next.width &&
        prev.height === next.height
          ? prev
          : next
      );
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(svg);
    const id = requestAnimationFrame(measure);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(id);
    };
  }, [svg]);

  const frameRef = useRef<() => void>(() => undefined);
  const startLoop = () => {
    if (!rafRef.current) {
      lastFrame.current = performance.now();
      rafRef.current = requestAnimationFrame(() => frameRef.current());
    }
  };

  const pointer = usePointerPresence(
    svg?.parentElement,
    light.hover && !reducedMotion,
    startLoop
  );

  // Particles stay drawn after the reveal; they pause offscreen / tab hidden.
  const visible = useLiveVisibility(svg, startLoop);
  useSeriesStrokeFade(svg, dustOnlyAmount(light.effect, light.fx));

  /**
   * The focus: the hovered marks, each tagged with its id in the id map and
   * mode 2 (light exactly that mark's pixels — no radius, nothing adjacent).
   * Bar charts: every series' bar at the hovered index. Elsewhere (pie,
   * radar, ring): the mark under the pointer. Boxes are client px.
   */
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: branches across cartesian, radar, and DOM mark hit-testing
  const hoverTargets = (v: typeof live.current) => {
    const out: HoverTarget[] = [];
    if (!svg) {
      return out;
    }
    const tip = hoverStore?.getSnapshot().tooltipData ?? null;
    const p = pointer.current;
    const radarActive = svg.getAttribute("data-radar-active");
    const isRadar = svg.hasAttribute("data-radar-chart");
    if (!((tip && v.margin) || p.inside || radarActive !== null)) {
      return out;
    }
    const list = collectMarks(svg, v.marks);
    const els: SVGGraphicsElement[] = [];
    if (isRadar) {
      if (radarActive !== null) {
        let matchEl: SVGGraphicsElement | null = null;
        let matchId = 0;
        for (let i = 0; i < list.length; i++) {
          const item = list[i];
          if (!item) {
            continue;
          }
          const group = item.el.closest("[data-radar-index]");
          if (group?.getAttribute("data-radar-index") !== radarActive) {
            continue;
          }
          if (item.el.tagName.toLowerCase() === "path" || !matchEl) {
            matchEl = item.el;
            matchId = Math.min(255, i + 1);
            if (item.el.tagName.toLowerCase() === "path") {
              break;
            }
          }
        }
        if (matchEl) {
          const b = matchEl.getBoundingClientRect();
          out.push([b.left, b.top, b.right, b.bottom, matchId, 2]);
          els.push(matchEl);
        }
      }
    } else if (tip && v.margin) {
      const s = svg.getBoundingClientRect();
      const left = s.left + v.margin.left;
      const top = s.top + v.margin.top;
      const keys = Object.keys(tip.yPositions).slice(0, MAX_HOVER_ANCHORS);
      keys.forEach((key, i) => {
        const y = tip.yPositions[key];
        const x = tip.xPositions?.[key] ?? tip.x;
        if (!(typeof y === "number" && Number.isFinite(y))) {
          return;
        }
        const cx = left + x;
        const cy = top + y;
        // The point sits on the mark's edge (a bar's top): probe just inside.
        const hit =
          markAtPoint(list, cx, cy + 3) ??
          markAtPoint(list, cx, cy - 3) ??
          markAtPoint(list, cx - 3, cy) ??
          markAtPoint(list, cx + 3, cy);
        if (hit) {
          const b = hit.el.getBoundingClientRect();
          out[i] = [b.left, b.top, b.right, b.bottom, hit.id, 2];
          els.push(hit.el);
        }
      });
    } else {
      const hit = markAtPoint(list, p.clientX, p.clientY);
      if (hit) {
        const b = hit.el.getBoundingClientRect();
        out.push([b.left, b.top, b.right, b.bottom, hit.id, 2]);
        els.push(hit.el);
      }
    }
    if (els.length > 0) {
      focusEls.current = els;
    }
    return out;
  };

  /** Draw one frame. Returns true while there is still something moving. */
  // biome-ignore lint/complexity/noExcessiveCognitiveComplexity: one frame of the render loop
  const renderFrame = () => {
    const r = rendererRef.current;
    if (!(r && canvas && svg)) {
      return false;
    }
    const v = live.current;
    const now = performance.now();
    const dt = Math.min(0.1, (now - lastFrame.current) / 1000);
    lastFrame.current = now;
    const targets = v.hover ? hoverTargets(v) : [];
    const hasTarget = targets.some(Boolean);
    const hovering = stepPresence(pointer.current, dt, hasTarget);

    const sinceMount = now - mountedAt.current;
    const quiet = now - lastMutation.current;
    // The reveal window opens on mount and, once shut, stays shut: springs
    // settling or a hover later must not light the chart up again.
    const windowOpen =
      !reducedMotion &&
      (v.trackChanges ||
        (closedAt.current === null &&
          (sinceMount < MIN_WINDOW_MS || quiet < QUIET_MS) &&
          sinceMount < MAX_WINDOW_MS));
    if (!windowOpen && closedAt.current === null) {
      closedAt.current = reducedMotion ? now - v.linger : now;
    }
    // Same afterglow fade as the sweep: `linger` ms from when the reveal ends.
    const settle =
      closedAt.current === null
        ? 0
        : easeOutCubic(
            Math.min(1, (now - closedAt.current) / Math.max(1, v.linger))
          );
    const tau = Math.max(0.05, v.trail / 400);

    // Re-read the marks while anything can still be moving, or the size changed.
    const bleed = v.bleed;
    const rect = svg.getBoundingClientRect();
    // Every texture at device DPR (capped 2), like the GL canvas: at 1 CSS px
    // per texel the edges were upscaled 2× on retina and read as stair-steps.
    const maskScale = v.dpr;
    const maskW = Math.max(1, Math.round((rect.width + bleed * 2) * maskScale));
    const maskH = Math.max(
      1,
      Math.round((rect.height + bleed * 2) * maskScale)
    );
    const sizeKey = `${maskW}x${maskH}`;
    if (windowOpen || quiet < QUIET_MS || sizeKey !== lastMaskSize.current) {
      maskCtx.current ??= document.createElement("canvas").getContext("2d");
      const ctx = maskCtx.current;
      if (ctx) {
        if (ctx.canvas.width !== maskW || ctx.canvas.height !== maskH) {
          ctx.canvas.width = maskW;
          ctx.canvas.height = maskH;
        }
        paintDomMask({
          ctx,
          svg,
          originX: rect.left - bleed,
          originY: rect.top - bleed,
          scale: maskScale,
          marks: v.marks,
        });
        r.setMask(ctx.canvas);
        lastMaskSize.current = sizeKey;
        colorPainted.current = false;
      }
    }
    if (v.seriesPalette && !colorPainted.current) {
      colorCtx.current ??= document.createElement("canvas").getContext("2d");
      const cc = colorCtx.current;
      if (cc) {
        if (cc.canvas.width !== maskW || cc.canvas.height !== maskH) {
          cc.canvas.width = maskW;
          cc.canvas.height = maskH;
        }
        paintDomColorMap({
          ctx: cc,
          svg,
          originX: rect.left - bleed,
          originY: rect.top - bleed,
          scale: maskScale,
          marks: v.marks,
          fallback: seriesColor ?? firstFill ?? "#fff",
        });
        r.setColorMap(cc.canvas);
        colorPainted.current = true;
      }
    }
    // Focus mask: the hovered marks' coverage + inner rim, repainted when
    // they change or move (a pie slice sliding out on hover).
    if (focusEls.current.length > 0) {
      let key = `${maskW}x${maskH}:${svg.getAttribute("data-radar-active") ?? ""}`;
      for (const el of focusEls.current) {
        const b = el.getBoundingClientRect();
        key += `|${b.left.toFixed(1)},${b.top.toFixed(1)},${b.width.toFixed(1)},${b.height.toFixed(1)}`;
      }
      if (key !== focusKey.current) {
        focusCtx.current ??= document.createElement("canvas").getContext("2d");
        const fc = focusCtx.current;
        if (fc) {
          if (fc.canvas.width !== maskW || fc.canvas.height !== maskH) {
            fc.canvas.width = maskW;
            fc.canvas.height = maskH;
          }
          paintFocusMask({
            ctx: fc,
            elements: focusEls.current,
            originX: rect.left - bleed,
            originY: rect.top - bleed,
            scale: maskScale,
          });
          r.setFocus(fc.canvas);
          focusKey.current = key;
        }
      }
    }
    r.stepHeat(Math.exp(-dt / tau), windowOpen ? 1 : 0);

    const c = canvas.getBoundingClientRect();
    const origin = { x: c.left, y: c.top };
    const { plotX, plotY, maskRect } = placeInCanvas(origin, rect, rect, bleed);
    const p = pointer.current;
    const capture = v.capturing && sceneReady.current;
    const uiRoot = (capture ? stage?.stage : null) ?? svg.parentElement ?? svg;
    const keep = collectKeepRects(uiRoot, origin);
    // Pointer gone but the pool still fading: hold the anchors where they are.
    const held =
      !hasTarget && hovering ? heldTargets(anchors.current) : targets;
    const { boxes: hoverBoxes, tags: hoverTags } = stepGlideBoxes(
      anchors.current,
      held,
      dt,
      -origin.x,
      -origin.y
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
      driver: "heat",
      front: 0,
      plotX,
      plotY,
      plotWidth: rect.width,
      plotHeight: rect.height,
      canvasWidth: c.width,
      canvasHeight: c.height,
      dpr: v.dpr,
      time: sinceMount / 1000,
      settle,
      effect: v.effect,
      fx: resolveFx(v.effect, v.fx),
      maskRect,
      hover: [hoverBoxes[0] ?? 0, hoverBoxes[1] ?? 0, p.presence],
      hoverBoxes,
      hoverTags,
      hoverRadius: v.hoverRadius,
      capture,
      sceneRect: [bleed, bleed, c.width - bleed * 2, c.height - bleed * 2],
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

    // Done once the afterglow has faded (or, tracking, once the heat is gone)
    // and the pointer has let go.
    const cooled = quiet > QUIET_MS + tau * 4000;
    if ((settle >= 1 || (v.trackChanges && cooled)) && !hovering) {
      // Particles: the marks are the dust, so leave it up and keep it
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

  // Watch the svg: any geometry change re-opens the loop.
  useEffect(() => {
    if (!svg) {
      return;
    }
    const mo = new MutationObserver(() => {
      lastMutation.current = performance.now();
      if (!reducedMotion) {
        startLoop();
      }
    });
    mo.observe(svg, { attributes: true, childList: true, subtree: true });
    const first = svg.querySelector<SVGElement>(
      "path[fill]:not([fill='none']):not([fill='transparent']), rect[fill]:not([fill='transparent'])"
    );
    if (first) {
      setFirstFill(getComputedStyle(first).fill);
    }
    return () => mo.disconnect();
  }, [svg, reducedMotion]);

  // GL lives as long as the canvas element (it moves when capture flips).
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
    lastMaskSize.current = "";
    colorPainted.current = false;
    focusKey.current = "";
    exclude.current.key = "";
    setRenderer(created);
    if (!reducedMotion) {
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
  const chartPhase = chart?.chartPhase;
  useEffect(() => {
    if (renderer) {
      startLoop();
    }
  }, [renderer, light.effect, chartPhase]);

  // Capture: upload each new snapshot of the chart and draw it in the same paint.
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

  const anchor = <g data-shader-reveal-anchor="" ref={anchorRef} />;
  const bleed = light.bleed;

  if (capturing && stage?.stage) {
    if (!stageSize) {
      return anchor;
    }
    return (
      <>
        {anchor}
        {createPortal(
          <SurfaceCanvas
            blend="normal"
            dpr={dpr}
            height={stageSize.height + bleed * 2}
            left={-bleed}
            onCanvas={setCanvas}
            slot="shader-reveal"
            top={-bleed}
            width={stageSize.width + bleed * 2}
          />,
          stage.stage
        )}
      </>
    );
  }

  const host = svg?.parentElement;
  if (!(host && box)) {
    return anchor;
  }

  return (
    <>
      {anchor}
      {createPortal(
        <SurfaceCanvas
          blend={light.blend}
          dpr={dpr}
          height={box.height + bleed * 2}
          left={box.left - bleed}
          onCanvas={setCanvas}
          slot="shader-reveal"
          top={box.top - bleed}
          width={box.width + bleed * 2}
        />,
        host
      )}
    </>
  );
}
