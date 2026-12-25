"use client";

import { useEffect, useRef } from "react";
import { resolveFx, type ShaderRevealFx } from "./effect-params";
import type { AnyShaderRevealEffect } from "./effects";

/**
 * Helpers for the particles effect, which (unlike the others) stays drawn
 * after the reveal: the series *is* the dust, so it keeps twinkling.
 */

/** Chart phases in which the series is on screen and the dust may show. */
export function particlesAlive(effect: AnyShaderRevealEffect, phase?: string) {
  return (
    effect === "particles" &&
    (phase === undefined || phase === "ready" || phase === "revealing")
  );
}

/** The "Dust only" amount (0–1), or 0 for any other effect. */
export function dustOnlyAmount(
  effect: AnyShaderRevealEffect,
  fx?: ShaderRevealFx
) {
  if (effect !== "particles") {
    return 0;
  }
  return Math.min(1, Math.max(0, resolveFx("particles", fx)[5] ?? 0));
}

/**
 * True while `element` is in the viewport and the tab is visible. Calls
 * `onVisible` when it comes back, so a paused loop can restart.
 */
export function useLiveVisibility(
  element: Element | null | undefined,
  onVisible: () => void
) {
  const state = useRef({ onscreen: true, live: true });
  const callback = useRef(onVisible);
  callback.current = onVisible;

  useEffect(() => {
    const s = state.current;
    const update = () => {
      const was = s.live;
      s.live = s.onscreen && !document.hidden;
      if (s.live && !was) {
        callback.current();
      }
    };
    let io: IntersectionObserver | null = null;
    if (element && typeof IntersectionObserver !== "undefined") {
      io = new IntersectionObserver((entries) => {
        const entry = entries.at(-1);
        if (entry) {
          s.onscreen = entry.isIntersecting;
          update();
        }
      });
      io.observe(element);
    }
    document.addEventListener("visibilitychange", update);
    update();
    return () => {
      io?.disconnect();
      document.removeEventListener("visibilitychange", update);
      s.onscreen = true;
    };
  }, [element]);

  return state;
}

/** Series strokes: unfilled, stroked paths outside the tooltip and defs. */
const STROKE_SELECTOR =
  'path[stroke]:not([stroke="none"]):is([fill="none"], [fill="transparent"])';
const SKIP_ANCESTOR = '[data-slot^="tooltip"], defs, clipPath, mask, pattern';

/**
 * "Dust only" without capture: fade the chart's own series strokes to
 * `1 - amount` so the particles alone draw the series. Re-applied when the
 * chart swaps its paths; restored when `amount` drops to 0 or on unmount.
 */
export function useSeriesStrokeFade(
  root: Element | null | undefined,
  amount: number
) {
  useEffect(() => {
    if (!root || amount <= 0) {
      return;
    }
    const touched = new Set<SVGPathElement>();
    const opacity = String(1 - amount);
    const apply = () => {
      for (const el of root.querySelectorAll<SVGPathElement>(STROKE_SELECTOR)) {
        if (el.closest(SKIP_ANCESTOR)) {
          continue;
        }
        if (el.style.getPropertyValue("opacity") !== opacity) {
          el.style.setProperty("opacity", opacity);
        }
        touched.add(el);
      }
    };
    apply();
    // Only structure changes: our own style writes don't retrigger it.
    const mo = new MutationObserver(apply);
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      for (const el of touched) {
        el.style.removeProperty("opacity");
      }
    };
  }, [root, amount]);
}
