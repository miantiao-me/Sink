/** Cell colours, built from the chart tokens so every theme works. */
import type { PatternPresetKey } from "../pattern-preset";
import { at } from "./treemap-geometry";
import {
  buildHierarchy,
  type Hierarchy,
  pathTo,
  type TreemapItem,
  type TreemapNode,
} from "./treemap-hierarchy";

export type TreemapColorBy = "group" | "value" | "mono";

export interface TreemapColorOptions {
  /** What colour stands for. Default: `"group"` */
  colorBy?: TreemapColorBy;
  /** One colour per group, or the first one for `"value"`. */
  colors?: readonly string[];
  /** How far smaller siblings fade into the background, 0 to 1. */
  fade?: number;
}

export const treemapCssVars = {
  background: "var(--chart-background)",
  foreground: "var(--foreground)",
  slice1: "var(--chart-1)",
  slice2: "var(--chart-2)",
  slice3: "var(--chart-3)",
  slice4: "var(--chart-4)",
  slice5: "var(--chart-5)",
};

/** Keeps near-black and near-white tokens from shouting over the others. */
const temper = (color: string) =>
  `oklch(from ${color} clamp(0.34, l, 0.76 + c) c h)`;

export const defaultTreemapColors: readonly string[] = [
  treemapCssVars.slice1,
  treemapCssVars.slice2,
  treemapCssVars.slice3,
  treemapCssVars.slice4,
  treemapCssVars.slice5,
];

/** Share of the chart colour in a full-strength cell. */
const STRENGTH = 0.86;

/** Text next to the chart rather than on a cell. */
export const SOFT_INK = `color-mix(in oklab, ${treemapCssVars.foreground} 82%, ${treemapCssVars.background})`;

export const mixWithGround = (color: string, percent: number) =>
  `color-mix(in oklab, ${color} ${Math.round(percent * 10) / 10}%, ${treemapCssVars.background})`;

const soften = (color: string, strength: number) =>
  mixWithGround(color, strength * 100);

/**
 * Text on a solid cell. Light or dark is picked on the luminance WCAG uses, at
 * the point where both give 4.58:1, so no colour can drop below 4.5:1. Where
 * there is contrast to spare, the text softens towards 7:1.
 */
export function inkOn(tone: string): string {
  const light = "clamp(0, (0.179 - y) * 1e6, 1)";
  const pale = "clamp(0.86, (y + 0.05) * 7 - 0.05, 1)";
  const deep = "clamp(0, (y + 0.05) / 7 - 0.05, 0.012)";
  const ink = `(${light} * ${pale} + (1 - ${light}) * ${deep})`;
  return `color(from ${tone} xyz-d65 calc(${ink} * 0.9505) calc(${ink}) calc(${ink} * 1.089))`;
}

const CONTOUR_GROUND = 26;
export const CONTOUR_OPACITY = 0.09;
/** Set by the engine: how much color the lines around a label add up to. */
export const CONTOUR_DEPTH = "--chart-treemap-depth";

export const contourGround = (tone: string) =>
  mixWithGround(tone, CONTOUR_GROUND);

/** The color behind a label on top of its contour lines. */
export const contourSummit = (tone: string) =>
  `color-mix(in srgb, ${tone} var(--chart-treemap-depth, 0%), ${contourGround(tone)})`;

/** Past the last colour, blends of two of them instead of repeats. */
function groupColor(position: number, colors: readonly string[]): string {
  const first = at(colors, position % colors.length);
  if (position < colors.length) {
    return first;
  }
  const second = at(colors, (position + 2) % colors.length);
  return `color-mix(in oklab, ${first} 55%, ${second})`;
}

export const defaultTreemapPatterns: readonly PatternPresetKey[] = [
  "diagonal-up",
  "dots",
  "horizontal-dashed",
  "diagonal-dots-down",
  "vertical",
  "grid-dotted",
  "circles-dense",
  "diagonal-down",
];

export interface Tone {
  /** The colour a solid cell is filled with. Always a colour. */
  tone: string;
  /** A paint of the node's own, such as `url(#id)`. */
  paint?: string;
  /** Position of the top-level group, for patterns. */
  group: number;
}

interface Palette {
  mode: TreemapColorBy;
  colors: readonly string[];
  strength: number;
  fade: number;
}

function paletteOf({
  colorBy = "group",
  colors,
  fade = 0.5,
}: TreemapColorOptions): Palette {
  return {
    mode: colorBy,
    // Colors passed in are drawn as they are; tokens are evened out first.
    ...(colors?.length
      ? { colors, strength: 1 }
      : { colors: defaultTreemapColors.map(temper), strength: STRENGTH }),
    fade,
  };
}

const monoStrength = (position: number) =>
  Math.max(0.12, 0.42 - position * 0.06);

function groupTone(
  position: number,
  { mode, colors, strength }: Palette
): string {
  if (mode === "mono") {
    return soften(treemapCssVars.foreground, monoStrength(position));
  }
  return soften(
    mode === "value" ? at(colors, 0) : groupColor(position, colors),
    strength
  );
}

export interface TreemapTones {
  nodes: Tone[];
  /** Tone of each top-level group, by position in the data. */
  groups: string[];
}

export function buildTones(
  hierarchy: Hierarchy,
  options: TreemapColorOptions
): TreemapTones {
  const palette = paletteOf(options);
  const { mode, colors, fade, strength } = palette;
  const root = at(hierarchy.nodes, 0);
  const flat = root.height <= 1;
  const largestLeaf = Math.max(
    ...hierarchy.nodes.filter((n) => n.height === 0).map((n) => n.value)
  );
  const nodes: Tone[] = [];
  const resolve = (node: TreemapItem): Tone => {
    const path = pathTo(hierarchy, node);
    const top = path[1];
    const group =
      flat || top === undefined ? 0 : at(hierarchy.nodes, top).position;
    const paint = node.fill;
    if (node.color) {
      return { tone: node.color, paint, group };
    }
    if (mode === "value") {
      const share = Math.sqrt(node.value / largestLeaf);
      const weight = 0.9 - (1 - Math.min(1, share)) * 0.76;
      return { tone: soften(at(colors, 0), weight), paint, group };
    }
    const siblings = hierarchy.nodes[node.parent]?.children ?? [];
    const rank =
      siblings.length > 1 && (flat || node.depth > 1)
        ? siblings.indexOf(node.index) / (siblings.length - 1)
        : 0;
    // The closest group with a color of its own passes it down.
    const inherited = path
      .map((index) => at(hierarchy.nodes, index).color)
      .reduce((closest, color) => color ?? closest, undefined);
    const tone =
      mode === "mono"
        ? soften(
            treemapCssVars.foreground,
            monoStrength(group) * (1 - rank * fade * 0.7)
          )
        : soften(
            inherited ?? groupColor(group, colors),
            strength * (1 - rank * fade)
          );
    return { tone, paint, group };
  };
  for (const node of hierarchy.nodes) {
    nodes.push(resolve(node));
  }
  const groups: string[] = [];
  for (const index of flat ? [] : root.children) {
    const child = at(hierarchy.nodes, index);
    groups[child.position] = child.color ?? groupTone(child.position, palette);
  }
  if (flat) {
    groups[0] = groupTone(0, palette);
  }
  return { nodes, groups };
}

export interface TreemapLegendItem {
  /** Id for `hoveredId` and `focusId`. */
  id: string;
  label: string;
  value: number;
  maxValue: number;
  color: string;
}

/**
 * The top-level groups with their colours, ready for `Legend`. Pass the same
 * `sort` and colour options as the chart.
 */
export function treemapLegendItems(
  data: TreemapNode,
  {
    sort = true,
    ...options
  }: TreemapColorOptions & {
    /** Largest first, or `false` for the order in the data. Default: `true` */
    sort?: boolean;
  } = {}
): TreemapLegendItem[] {
  const hierarchy = buildHierarchy(data, sort);
  const { nodes } = buildTones(hierarchy, options);
  const root = at(hierarchy.nodes, 0);
  return root.children.map((index) => {
    const { id, name, value } = at(hierarchy.nodes, index);
    return {
      id,
      label: name,
      value,
      maxValue: root.value,
      color: at(nodes, index).tone,
    };
  });
}
