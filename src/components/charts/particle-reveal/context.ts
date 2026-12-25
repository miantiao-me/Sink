"use client";

import type { Transition } from "motion/react";
import { createContext, useContext, useEffect, useRef } from "react";
import type { ParticleRevealKind } from "./settings";

/**
 * The only file chart components import. It holds no WebGL: without a
 * `<ParticleReveal>` above, `useParticleMark` returns 0 and does nothing.
 */

/** What the engine needs to know to form one mark out of particles. */
export interface ParticleMarkSpec {
  /**
   * An element that is NOT transformed by the entry animation, and whose local
   * coordinates `path`, `bounds` and the callbacks below use. An SVG element
   * uses its user space, an HTML element its top-left corner.
   */
  frame: Element | null;
  /** The finished mark, absolute SVG path data. */
  path: string;
  /** For an outline: its width. `path` is stroked instead of filled. */
  stroke?: number;
  /** Box around `path`: `[x0, y0, x1, y1]`. Keep it tight, it is rasterised. A stroke's width is added. */
  bounds: readonly [number, number, number, number];
  /** Solid colour, or stops blended by a 0–1 position. CSS variables are fine. */
  color:
    | string
    | { stops: readonly string[]; at: (x: number, y: number) => number };
  /** Opacity the finished mark has at a point. Default 1. */
  opacity?: number | ((x: number, y: number) => number);
  /** The mark's own entry progress (0–1) at the moment it first covers a point. */
  progressAt: (x: number, y: number) => number;
  /**
   * Extra delay at a point, in seconds, for marks that stagger inside one
   * tween. Default 0.
   */
  delayAt?: (x: number, y: number) => number;
  /**
   * How particles travel. `polar`: swirls round a centre the way the entry
   * sweeps, `direction` 1 clockwise, -1 counter-clockwise. `linear`: streams
   * in from the side the unit vector points to.
   */
  flow:
    | { type: "polar"; center: readonly [number, number]; direction: 1 | -1 }
    | { type: "linear"; direction: readonly [number, number] };
}

export interface ParticleMark {
  kind: ParticleRevealKind;
  /** The mark's own entry delay in seconds, without the particle lead. */
  delay: number;
  transition: Transition | undefined;
  /** Read once, when the particles are built. `null` = nothing to draw. */
  spec: () => ParticleMarkSpec | null;
}

export interface ParticleRevealContextValue {
  /** Seconds the solid marks wait so particles can form ahead of them. */
  leadFor: (kind: ParticleRevealKind) => number;
  /** Start a mark's particles now. Returns a cancel function. */
  play: (mark: ParticleMark) => () => void;
}

export const ParticleRevealContext =
  createContext<ParticleRevealContextValue | null>(null);

export interface UseParticleMarkOptions extends ParticleMark {
  /** False while the mark isn't animating in (static, not revealed yet). */
  enabled: boolean;
  /** Change it to replay, like `useMountProgress`'s `replayKey`. */
  replayKey?: number | string;
}

/**
 * Form a mark out of particles ahead of its own entry. Returns the seconds to
 * ADD to that entry's delay: 0 without `<ParticleReveal>`, under reduced
 * motion, or without WebGL.
 *
 *   const lead = useParticleMark({ kind: "pie", enabled: true, delay, … });
 *   const progress = useMountProgress(enterTransition, delay + lead, key);
 */
export function useParticleMark(options: UseParticleMarkOptions): number {
  const context = useContext(ParticleRevealContext);
  const latest = useRef({ options, context });
  useEffect(() => {
    latest.current = { options, context };
  });
  const { kind, enabled, delay, replayKey } = options;
  const lead = context?.leadFor(kind) ?? 0;

  // The context is read through the ref: new settings must not restart the
  // particles alone, on top of a mark that has already entered.
  const active = context !== null && enabled;
  useEffect(() => {
    if (!active) {
      return;
    }
    return latest.current.context?.play({
      kind,
      delay,
      transition: latest.current.options.transition,
      spec: () => latest.current.options.spec(),
    });
  }, [active, kind, delay, lead, replayKey]);

  return lead;
}
