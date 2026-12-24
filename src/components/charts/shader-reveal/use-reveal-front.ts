"use client";

import { animate, type Transition } from "motion/react";
import { useEffect, useRef } from "react";
import {
  clipRevealTransition,
  DEFAULT_CHART_ENTER_TRANSITION,
} from "../animation";
import type { ChartPhase } from "../chart-phase";

/**
 * Where the chart's reveal is, as a number the render loop can read without
 * re-rendering React. It replays the chart's own clip-reveal transition
 * (same duration, same ease, same start), so the light rides exactly on the
 * clip edge instead of approximating it.
 *
 * `progress` runs 0 → 1 with the clip; `doneAt` is stamped when it lands so
 * the afterglow can fade from there. `startedAt` is null until a reveal runs.
 */
export interface RevealFrontState {
  progress: number;
  startedAt: number | null;
  doneAt: number | null;
}

export function useRevealFront({
  chartPhase,
  revealEpoch,
  enterTransition,
  animationDuration,
  disabled,
  onStart,
}: {
  chartPhase: ChartPhase;
  revealEpoch?: number;
  enterTransition?: Transition;
  animationDuration: number;
  disabled?: boolean;
  onStart?: () => void;
}) {
  const state = useRef<RevealFrontState>({
    progress: 1,
    startedAt: null,
    doneAt: null,
  });
  const controls = useRef<ReturnType<typeof animate> | null>(null);
  const onStartRef = useRef(onStart);
  onStartRef.current = onStart;

  const isRevealing = chartPhase === "revealing";
  // Same transition the shell hands `ChartRevealClip`.
  const transitionKey = JSON.stringify(enterTransition ?? animationDuration);

  useEffect(() => {
    if (!isRevealing || disabled || animationDuration <= 0) {
      return;
    }
    const effective: Transition = enterTransition ?? {
      ...DEFAULT_CHART_ENTER_TRANSITION,
      duration: animationDuration / 1000,
    };
    controls.current?.stop();
    const now = performance.now();
    state.current = { progress: 0, startedAt: now, doneAt: null };
    onStartRef.current?.();
    controls.current = animate(0, 1, {
      ...clipRevealTransition(effective),
      onUpdate: (v) => {
        state.current.progress = v;
      },
      onComplete: () => {
        state.current.progress = 1;
        state.current.doneAt = performance.now();
      },
    });
    // Deliberately not stopped when the phase flips to "ready": the shell can
    // settle a frame before the tween lands, and the light should finish.
  }, [isRevealing, revealEpoch, transitionKey, disabled]);

  useEffect(() => () => controls.current?.stop(), []);

  return state;
}
