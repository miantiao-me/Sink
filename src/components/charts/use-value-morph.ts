"use client";

import {
  animate,
  type MotionValue,
  useMotionValue,
  useReducedMotion,
  useTransform,
} from "motion/react";
import { useLayoutEffect, useRef, useState } from "react";
import { DATA_MORPH_DURATION_MS, DATA_MORPH_EASE } from "./motion-utils";

function lerpValues(
  from: readonly number[],
  to: readonly number[],
  progress: number
): number[] {
  return to.map((target, index) => {
    const start = from[index] ?? target;
    return start + (target - start) * progress;
  });
}

/**
 * Tweens a few numbers (slice angles, radii…) from what is on screen to new
 * targets when they change after the enter animation — the polar-chart
 * counterpart of the cartesian data morph (same duration and ease).
 *
 * `morphing` is true only while a tween runs: bind `values` (via
 * `useTransform`) to the element then, and render plain static attributes
 * otherwise, so no Motion subscription outlives the morph. Interrupting a
 * tween restarts from the values currently drawn.
 */
export function useValueMorph(
  targets: readonly number[],
  {
    enabled,
    durationMs = DATA_MORPH_DURATION_MS,
  }: { enabled: boolean; durationMs?: number }
): { values: MotionValue<number[]>; morphing: boolean } {
  const reducedMotion = useReducedMotion();
  const key = targets.join(",");
  const fromRef = useRef<readonly number[]>(targets);
  const toRef = useRef<readonly number[]>(targets);
  const shownRef = useRef<readonly number[]>(targets);
  const prevKeyRef = useRef(key);
  const progress = useMotionValue(1);
  const [morphing, setMorphing] = useState(false);
  // Read by the effect without restarting it: only new targets start a morph.
  const optionsRef = useRef({ active: false, durationMs });
  optionsRef.current = {
    active: enabled && !reducedMotion && durationMs > 0,
    durationMs,
  };

  const values = useTransform(progress, (p) => {
    const next = lerpValues(fromRef.current, toRef.current, p);
    shownRef.current = next;
    return next;
  });

  // Layout effect: the first morph frame is committed before paint, so the
  // new target never flashes ahead of the tween.
  // biome-ignore lint/correctness/useExhaustiveDependencies: targets are read through `key`
  useLayoutEffect(() => {
    if (prevKeyRef.current === key) {
      return;
    }
    prevKeyRef.current = key;
    const { active, durationMs: duration } = optionsRef.current;
    fromRef.current = active ? shownRef.current : targets;
    toRef.current = targets;
    if (!active) {
      shownRef.current = targets;
      progress.jump(1);
      setMorphing(false);
      return;
    }
    progress.jump(0);
    setMorphing(true);
    const control = animate(progress, 1, {
      duration: duration / 1000,
      ease: [...DATA_MORPH_EASE],
      onComplete: () => setMorphing(false),
    });
    return () => control.stop();
  }, [key, progress]);

  return { values, morphing };
}
