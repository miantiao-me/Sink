"use client";

import { memo } from "react";
import { type PatternPresetKey, renderPatternPreset } from "../pattern-preset";
import {
  CONTOUR_OPACITY,
  contourGround,
  contourSummit,
  defaultTreemapPatterns,
  inkOn,
  mixWithGround,
  SOFT_INK,
  type Tone,
  treemapCssVars,
} from "./treemap-colors";
import { useTreemap } from "./treemap-context";
import { VALUE_WEIGHT } from "./treemap-engine";
import { at } from "./treemap-geometry";

export type TreemapFill = "solid" | "outline" | "pattern";

export interface TreemapCellsProps {
  /** How cells are painted. Default: `"solid"` */
  fill?: TreemapFill;
  /** Corner radius in px. Small cells get less. Default: 6 */
  radius?: number;
  /** Outline width in px, for the outline fill. Default: 1.25 */
  strokeWidth?: number;
  /** One pattern per group, for the pattern fill. */
  patterns?: readonly PatternPresetKey[];
}

const PATTERN_GROUND = 20;

function cellPaint(
  { tone, paint, group }: Tone,
  fill: TreemapFill,
  contours: boolean,
  patternId: string
) {
  if (contours) {
    return fill === "outline"
      ? { fill: treemapCssVars.background, stroke: tone }
      : { fill: contourGround(tone), stroke: "none" };
  }
  if (paint) {
    return { fill: paint, stroke: "none" };
  }
  if (fill === "outline") {
    return { fill: mixWithGround(tone, 8), stroke: tone };
  }
  return {
    fill: fill === "pattern" ? `url(#${patternId}-${group})` : tone,
    stroke: "none",
  };
}

/** The leaves of the tree. Holds their labels and contour lines too. */
export const TreemapCells = memo(function TreemapCells({
  fill = "solid",
  strokeWidth = 1.25,
  patterns = defaultTreemapPatterns,
}: TreemapCellsProps) {
  const { hierarchy, tones, config, patternId } = useTreemap();
  const contours = config.contours !== null;
  const patterned = fill === "pattern" && !contours;
  return (
    <g>
      {patterned
        ? tones.groups.map((tone, group) => (
            <g key={group}>
              {renderPatternPreset(
                at(patterns, group % patterns.length),
                `${patternId}-${group}`,
                {
                  color: tone,
                  opacity: 0.75,
                  tileBackground: mixWithGround(tone, PATTERN_GROUND),
                }
              )}
            </g>
          ))
        : null}
      {hierarchy.nodes.map((node) => {
        if (node.parent < 0) {
          return null;
        }
        const tone = at(tones.nodes, node.index);
        const textured = !contours && (patterned || tone.paint !== undefined);
        const contoured = contours && fill !== "outline";
        const solid = fill === "solid" && !contours && !textured;
        const ground = contoured ? contourSummit(tone.tone) : tone.tone;
        return (
          // The engine fills in the role, the name and the shape.
          <g
            className="outline-none"
            data-cell={node.index}
            key={node.id}
            style={{ display: "none" }}
          >
            <path
              strokeWidth={strokeWidth}
              style={cellPaint(tone, fill, contours, patternId)}
            />
            <g
              fill={fill === "outline" ? "none" : tone.tone}
              fillOpacity={CONTOUR_OPACITY}
              stroke={tone.tone}
              strokeOpacity={0.6}
              strokeWidth={1}
            />
            <TreemapText
              halo={
                textured ? mixWithGround(tone.tone, PATTERN_GROUND) : undefined
              }
              index={node.index}
              ink={solid || contoured ? inkOn(ground) : SOFT_INK}
              kind="label"
            />
          </g>
        );
      })}
    </g>
  );
});

TreemapCells.displayName = "TreemapCells";

/** Text slots the engine fills. A cell owns its text, so cells on top hide it. */
export function TreemapText({
  index,
  kind,
  ink,
  halo,
}: {
  index: number;
  kind: "label" | "name";
  ink: string;
  halo?: string;
}) {
  return (
    <g
      data-label={kind === "label" ? index : undefined}
      data-name={kind === "name" ? index : undefined}
      // For browsers without relative colors.
      fill={treemapCssVars.foreground}
      fontWeight={VALUE_WEIGHT}
      paintOrder="stroke"
      pointerEvents={kind === "label" ? "none" : undefined}
      stroke={halo ?? "none"}
      strokeLinejoin="round"
      strokeWidth={halo ? 4 : 0}
      style={{ display: "none", fill: ink }}
    >
      <text />
      <text />
      <text />
    </g>
  );
}
