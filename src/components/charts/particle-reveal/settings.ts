/** Charts with particle marks. Each has its own preset in `presets/`. */
export type ParticleRevealKind = "ring" | "pie" | "radial" | "funnel";

/**
 * Every knob of a particle reveal. Lengths are CSS px, times are ms. The look
 * is `<ParticleLine>`'s "assemble" reveal, and knobs the two share mean the
 * same thing and have the same defaults, except `trail`.
 */
export interface ParticleRevealSettings {
  /**
   * Particles per px² of the mark. `<ParticleLine>` counts per px of line
   * instead, as a line has no area to fill.
   */
  density: number;
  /** Hard cap per chart, spread evenly over its marks. */
  maxParticles: number;
  /** Particles gather for this long before the chart's own entry starts. */
  leadIn: number;
  /** Shortest and longest flight of a particle. */
  flight: readonly [number, number];
  /** Shortest and longest time a particle sparkles on the mark after landing. */
  life: readonly [number, number];
  /** How far out particles start. */
  spread: number;
  /**
   * Radians particles travel round the centre with the entry sweep (polar
   * charts; negative goes against it), or curl by (funnel).
   */
  swirl: number;
  /** Wobble while airborne. */
  turbulence: number;
  /** Landing softness: 1 = linear, higher = rushes in then settles gently. */
  landing: number;
  /** Particle size range. */
  size: readonly [number, number];
  /** Shimmer (0–1). */
  twinkle: number;
  /** How white-hot particles and the trail get (0–1). */
  heat: number;
  /**
   * Length of the glowing, freshly drawn stretch behind the mark's front. Off
   * (0) in the presets: it suits a thin line, but hazes over a filled mark.
   */
  trail: number;
  /** Particle colours in the air. `null` = each mark's own colour. */
  colors: readonly string[] | null;
}

/**
 * Seconds the solid marks wait for their particles. Never 0: charts read a
 * lead above 0 as "this mark forms from particles".
 */
export function particleLeadSeconds(settings: ParticleRevealSettings): number {
  return Math.max(1, settings.leadIn) / 1000;
}

/** Preset with the caller's knobs on top (`undefined` keeps the preset's value). */
export function mergeParticleSettings(
  preset: ParticleRevealSettings,
  overrides: Partial<ParticleRevealSettings>
): ParticleRevealSettings {
  const defined = Object.fromEntries(
    Object.entries(overrides).filter(([, value]) => value !== undefined)
  );
  return { ...preset, ...defined };
}
