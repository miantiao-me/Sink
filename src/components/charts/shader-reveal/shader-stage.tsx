"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { MAX_DPR } from "./light";

/**
 * Capture stage — wrap a chart so its shader can bend the chart's real pixels.
 *
 *   <ShaderStage>
 *     <AreaChart …>
 *       …
 *       <ChartShaderReveal effect="glitch" />
 *     </AreaChart>
 *   </ShaderStage>
 *
 * Uses the WICG html-in-canvas API (Chrome 157+): the chart is laid out as a
 * `drawable` child of a `<canvas content="drawable">`. On each `paint` event
 * the stage draws it with `drawElementImage()` — which also gives the live DOM
 * its hit-test geometry, so hover and clicks keep working — hands the bitmap
 * to the plugin's WebGL renderer, then clears its own canvas. What you see is
 * the plugin's canvas: the chart, bent by the effect, plus its light.
 *
 * Elsewhere (Firefox, Safari, Android, older Chrome) it renders the chart as
 * usual and plugins fall back to light-only.
 */

type DrawElementContext = CanvasRenderingContext2D & {
  drawElementImage: (
    element: Element,
    dx: number,
    dy: number,
    dw?: number,
    dh?: number
  ) => unknown;
};

type PaintableCanvas = HTMLCanvasElement & {
  requestPaint?: () => void;
};

export interface SceneConsumer {
  /** New chart pixels: upload `canvas` before it is cleared. */
  onScene: (canvas: HTMLCanvasElement) => void;
}

export interface ShaderStageValue {
  /** True when the browser can capture and a consumer is attached. */
  supported: boolean;
  /** The element plugins portal their canvas into and measure against. */
  stage: HTMLElement | null;
  attach: (consumer: SceneConsumer) => () => void;
  /** Ask for a fresh capture (e.g. on mount). */
  requestScene: () => void;
}

const ShaderStageContext = createContext<ShaderStageValue | null>(null);

export function useShaderStage() {
  return useContext(ShaderStageContext);
}

export function supportsHtmlInCanvas() {
  if (typeof window === "undefined") {
    return false;
  }
  return (
    "drawElementImage" in CanvasRenderingContext2D.prototype &&
    "requestPaint" in HTMLCanvasElement.prototype
  );
}

export interface ShaderStageProps {
  /** The chart (with its `ChartShaderReveal` / `ShaderReveal` inside). */
  children: ReactNode;
  /** Render the chart plainly (no capture) even where supported. Default false. */
  disabled?: boolean;
  /** Class on the stage's wrapper `div` (which is `position: relative`). */
  className?: string;
}

export function ShaderStage({
  children,
  disabled = false,
  className,
}: ShaderStageProps) {
  // Decided after mount so SSR and first client render agree.
  const [capable, setCapable] = useState(false);
  useEffect(() => setCapable(supportsHtmlInCanvas()), []);
  const active = capable && !disabled;

  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<PaintableCanvas>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const consumers = useRef(new Set<SceneConsumer>());
  const [stage, setStage] = useState<HTMLElement | null>(null);
  const [contentHeight, setContentHeight] = useState(0);

  useLayoutEffect(() => setStage(stageRef.current), []);

  // The canvas needs an explicit height: mirror the chart's laid-out height.
  useLayoutEffect(() => {
    const content = contentRef.current;
    if (!(active && content)) {
      return;
    }
    const ro = new ResizeObserver(() => {
      setContentHeight(content.offsetHeight);
    });
    ro.observe(content);
    setContentHeight(content.offsetHeight);
    return () => ro.disconnect();
  }, [active]);

  // Keep the canvas bitmap at CSS size × DPR.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!(active && canvas)) {
      return;
    }
    const size = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      canvas.requestPaint?.();
    };
    const ro = new ResizeObserver(size);
    ro.observe(canvas);
    size();
    return () => ro.disconnect();
  }, [active]);

  // Paint: draw the chart, hand it to consumers, then clear — unless nobody is
  // listening, in which case the stage simply shows the chart itself.
  useEffect(() => {
    const canvas = canvasRef.current;
    const content = contentRef.current;
    if (!(active && canvas && content)) {
      return;
    }
    const ctx = canvas.getContext("2d") as DrawElementContext | null;
    if (!ctx) {
      return;
    }
    const onPaint = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      try {
        // Give the destination size explicitly: the content box is the
        // canvas's CSS box, so it fills the bitmap 1:1 whatever the DPR.
        // (Scaling the context by DPR as well drew the chart at 2× on retina.)
        ctx.drawElementImage(content, 0, 0, canvas.width, canvas.height);
      } catch {
        // No snapshot yet (first frames) — the next paint will have one.
        return;
      }
      if (consumers.current.size === 0) {
        return;
      }
      for (const consumer of consumers.current) {
        consumer.onScene(canvas);
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    canvas.addEventListener("paint", onPaint);
    canvas.requestPaint?.();
    return () => canvas.removeEventListener("paint", onPaint);
  }, [active]);

  const value = useMemo<ShaderStageValue>(
    () => ({
      supported: active,
      stage,
      attach: (consumer) => {
        consumers.current.add(consumer);
        canvasRef.current?.requestPaint?.();
        return () => {
          consumers.current.delete(consumer);
          canvasRef.current?.requestPaint?.();
        };
      },
      requestScene: () => canvasRef.current?.requestPaint?.(),
    }),
    [active, stage]
  );

  if (!active) {
    return (
      <ShaderStageContext.Provider value={value}>
        <div
          className={className}
          ref={stageRef}
          style={{ position: "relative" }}
        >
          {children}
        </div>
      </ShaderStageContext.Provider>
    );
  }

  // Non-standard attributes: `content`/`drawable` (current spec) and
  // `layoutsubtree` (earlier Chrome builds) — React passes them through.
  const canvasAttrs = { content: "drawable", layoutsubtree: "" };
  const contentAttrs = { drawable: "" };

  return (
    <ShaderStageContext.Provider value={value}>
      <div
        className={className}
        ref={stageRef}
        style={{ position: "relative" }}
      >
        <canvas
          {...canvasAttrs}
          ref={canvasRef}
          style={{ display: "block", width: "100%", height: contentHeight }}
        >
          <div {...contentAttrs} ref={contentRef} style={{ width: "100%" }}>
            {children}
          </div>
        </canvas>
      </div>
    </ShaderStageContext.Provider>
  );
}
