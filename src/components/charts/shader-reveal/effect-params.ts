import type {
  AnyShaderRevealEffect,
  ExperimentalShaderRevealEffect,
  ShaderRevealEffect,
} from "./effects";

/**
 * Per-effect settings. Each effect reads up to six numbers from `uFx[0..5]`
 * in the shader; this table names them, in that order, with their ranges and
 * defaults. Defaults reproduce each effect's original look.
 */
export interface ShaderRevealEffectParam {
  key: string;
  label: string;
  min: number;
  max: number;
  step: number;
  default: number;
  unit?: "px" | "x" | "hz" | "";
}

export const FX_SLOTS = 6;

export const SHADER_REVEAL_EFFECT_PARAMS: Record<
  ShaderRevealEffect,
  ShaderRevealEffectParam[]
> = {
  aurora: [
    {
      key: "hueSpeed",
      label: "Hue speed",
      min: 0,
      max: 0.6,
      step: 0.01,
      default: 0.11,
    },
    {
      key: "hueScale",
      label: "Hue scale",
      min: 0.2,
      max: 4,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "coreWhite",
      label: "White-hot core",
      min: 0,
      max: 1,
      step: 0.05,
      default: 0.55,
    },
    {
      key: "glow",
      label: "Glow",
      min: 0,
      max: 3,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "shimmer",
      label: "Shimmer",
      min: 0,
      max: 2,
      step: 0.05,
      default: 0.85,
    },
  ],
  strings: [
    { key: "count", label: "Strands", min: 1, max: 12, step: 1, default: 9 },
    {
      key: "amplitude",
      label: "Amplitude",
      min: 0,
      max: 3,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "frequency",
      label: "Wave frequency",
      min: 0.2,
      max: 4,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "speed",
      label: "Speed",
      min: 0,
      max: 4,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "crossFlash",
      label: "Line flash",
      min: 0,
      max: 4,
      step: 0.05,
      default: 1.4,
    },
    {
      key: "haze",
      label: "Strand haze",
      min: 0,
      max: 1,
      step: 0.01,
      default: 0.12,
    },
  ],
  electric: [
    { key: "bolts", label: "Bolts", min: 1, max: 6, step: 1, default: 4 },
    {
      key: "jagged",
      label: "Jaggedness",
      min: 0,
      max: 4,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "strikeRate",
      label: "Strike rate",
      min: 0.1,
      max: 3,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "lead",
      label: "Lead ahead",
      min: 0,
      max: 300,
      step: 5,
      default: 80,
      unit: "px",
    },
    {
      key: "bloom",
      label: "Bloom",
      min: 0,
      max: 3,
      step: 0.05,
      default: 0.65,
      unit: "x",
    },
    {
      key: "paletteMix",
      label: "Palette tint",
      min: 0,
      max: 1,
      step: 0.05,
      default: 1,
    },
  ],
  glitch: [
    {
      key: "tear",
      label: "Row tear",
      min: 0,
      max: 200,
      step: 1,
      default: 70,
      unit: "px",
    },
    {
      key: "split",
      label: "Colour split",
      min: 0,
      max: 30,
      step: 0.5,
      default: 9,
      unit: "px",
    },
    {
      key: "rowSize",
      label: "Row band",
      min: 4,
      max: 60,
      step: 1,
      default: 16,
      unit: "px",
    },
    {
      key: "rate",
      label: "Glitch rate",
      min: 1,
      max: 60,
      step: 1,
      default: 16,
      unit: "hz",
    },
    {
      key: "blocks",
      label: "Block flashes",
      min: 0,
      max: 0.2,
      step: 0.005,
      default: 0.035,
    },
    {
      key: "scanlines",
      label: "Scanlines",
      min: 0,
      max: 1,
      step: 0.02,
      default: 0.22,
    },
  ],
  matrix: [
    {
      key: "cell",
      label: "Glyph size",
      min: 5,
      max: 20,
      step: 1,
      default: 9,
      unit: "px",
    },
    {
      key: "rainSpeed",
      label: "Rain speed",
      min: 0,
      max: 4,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "glyphRate",
      label: "Glyph change",
      min: 0,
      max: 4,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    { key: "tail", label: "Rain tail", min: 1, max: 30, step: 0.5, default: 7 },
    {
      key: "paletteMix",
      label: "Palette tint",
      min: 0,
      max: 1,
      step: 0.05,
      default: 1,
    },
  ],
};

/** Settings of the lab-only effects (see `effects.ts`). Not public yet. */
export const EXPERIMENTAL_EFFECT_PARAMS: Record<
  ExperimentalShaderRevealEffect,
  ShaderRevealEffectParam[]
> = {
  smoke: [
    {
      key: "scale",
      label: "Scale",
      min: 0.2,
      max: 4,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "lift",
      label: "Plume height",
      min: 8,
      max: 140,
      step: 1,
      default: 44,
      unit: "px",
    },
    {
      key: "speed",
      label: "Speed",
      min: 0,
      max: 4,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "thin",
      label: "Thinness",
      min: 0,
      max: 0.8,
      step: 0.01,
      default: 0.28,
    },
    {
      key: "whiteness",
      label: "Whiteness",
      min: 0,
      max: 1,
      step: 0.05,
      default: 0.3,
    },
  ],
  particles: [
    {
      key: "density",
      label: "Density",
      min: 0.25,
      max: 4,
      step: 0.05,
      default: 3,
      unit: "x",
    },
    {
      key: "spread",
      label: "Spread",
      min: 0,
      max: 40,
      step: 1,
      default: 12,
      unit: "px",
    },
    {
      key: "size",
      label: "Speck size",
      min: 0.3,
      max: 3,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "twinkle",
      label: "Twinkle",
      min: 0,
      max: 3,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "spark",
      label: "Spark at front",
      min: 0,
      max: 2.5,
      step: 0.05,
      default: 1,
      unit: "x",
    },
    {
      key: "dust",
      label: "Dust only",
      min: 0,
      max: 1,
      step: 0.05,
      default: 0,
    },
  ],
};

/** Every effect's settings, public and lab-only. */
export const ALL_EFFECT_PARAMS: Record<
  AnyShaderRevealEffect,
  ShaderRevealEffectParam[]
> = { ...SHADER_REVEAL_EFFECT_PARAMS, ...EXPERIMENTAL_EFFECT_PARAMS };

/**
 * Per-effect overrides, keyed by param key (see
 * `SHADER_REVEAL_EFFECT_PARAMS`). Missing keys use the default.
 */
export type ShaderRevealFx = Partial<Record<string, number>>;

export function effectDefaults(
  effect: AnyShaderRevealEffect
): Record<string, number> {
  return Object.fromEntries(
    ALL_EFFECT_PARAMS[effect].map((p) => [p.key, p.default])
  );
}

/** The six `uFx` slots for an effect, overrides applied. */
export function resolveFx(
  effect: AnyShaderRevealEffect,
  overrides?: ShaderRevealFx
): number[] {
  const out = new Array<number>(FX_SLOTS).fill(0);
  ALL_EFFECT_PARAMS[effect].forEach((p, i) => {
    out[i] = overrides?.[p.key] ?? p.default;
  });
  return out;
}
