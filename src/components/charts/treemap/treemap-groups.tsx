"use client";

import { memo } from "react";
import { TreemapText } from "./treemap-cells";
import { SOFT_INK } from "./treemap-colors";
import { useTreemap } from "./treemap-context";
import { at } from "./treemap-geometry";

export interface TreemapGroupsProps {
  /** Group names, where there is room for them. Default: true */
  labels?: boolean;
  /** Outline around each group. Default: true for bubbles */
  outline?: boolean;
  /** Tinted area behind each group. Default: true for bubbles */
  background?: boolean;
  /** Radius of the hollows in a bubble outline, in px. Default: 16 */
  smoothing?: number;
}

export const TREEMAP_GROUP_DEFAULTS = { labels: true, smoothing: 16 };

/** Names, outlines and backgrounds of the groups. */
export const TreemapGroups = memo(function TreemapGroups({
  outline,
  background,
}: TreemapGroupsProps) {
  const { hierarchy, tones, config } = useTreemap();
  const bubbles = config.layout === "bubbles";
  const groups = hierarchy.nodes.filter(
    (node) => node.height > 0 && node.parent >= 0
  );
  return (
    <g>
      {(bubbles && at(hierarchy.nodes, 0).height <= 1
        ? [at(hierarchy.nodes, 0), ...groups]
        : groups
      ).map((node) => {
        const position = at(tones.nodes, node.index).group;
        const tone =
          node.color ?? tones.groups[position] ?? at(tones.groups, 0);
        return (
          <path
            data-group={node.index}
            fill={tone}
            fillOpacity={(background ?? bubbles) ? 0.08 : 0}
            key={node.id}
            pointerEvents="none"
            stroke={tone}
            strokeOpacity={(outline ?? bubbles) ? 0.55 : 0}
            strokeWidth={1.25}
            style={{ display: "none" }}
          />
        );
      })}
      {groups.map((node) => (
        <TreemapText
          index={node.index}
          ink={SOFT_INK}
          key={node.id}
          kind="name"
        />
      ))}
    </g>
  );
});

TreemapGroups.displayName = "TreemapGroups";
