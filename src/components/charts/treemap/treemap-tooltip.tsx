"use client";

import { type CSSProperties, type ReactNode, useState } from "react";
import { TooltipBox } from "../tooltip/tooltip-box";
import { TooltipHeader } from "../tooltip/tooltip-content";
import {
  describeItem,
  type TreemapHoverInfo,
  type TreemapPointer,
  useTreemap,
  useTreemapPointer,
} from "./treemap-context";

export interface TreemapTooltipProps {
  /** Replaces the panel's content. */
  content?: (info: TreemapHoverInfo) => ReactNode;
  className?: string;
  /** Inline styles for the panel, such as a background or blur. */
  panelStyle?: CSSProperties;
  /** Fade the panel out when hover ends. Default: true */
  exit?: boolean;
}

const percent = (share: number) => {
  const value = share * 100;
  return `${value.toFixed(value < 10 ? 1 : 0)}%`;
};

function DefaultContent({ info }: { info: TreemapHoverInfo }) {
  const { trail, shareOfParent, parentName } = info;
  const rows = [["Value", info.formattedValue]];
  if (shareOfParent !== null) {
    rows.push([`Share of ${parentName}`, percent(shareOfParent)]);
  }
  rows.push(["Share of total", percent(info.shareOfTotal)]);
  return (
    <>
      <TooltipHeader className="flex items-center gap-2">
        <span
          className="size-2 shrink-0 rounded-full"
          style={{ backgroundColor: info.color }}
        />
        <span>{info.name}</span>
        {trail.length > 0 ? (
          <span className="font-normal text-chart-tooltip-muted">
            {trail.join(" / ")}
          </span>
        ) : null}
      </TooltipHeader>
      <div className="flex flex-col gap-2 px-3.5 py-3 text-sm">
        {rows.map(([label, value]) => (
          <div className="flex items-center justify-between gap-6" key={label}>
            <span className="text-chart-tooltip-muted">{label}</span>
            <span className="font-medium text-chart-tooltip-foreground tabular-nums">
              {value}
            </span>
          </div>
        ))}
      </div>
    </>
  );
}

/** Name, value and shares of the cell or group under the pointer. */
export function TreemapTooltip({
  content,
  className = "",
  panelStyle,
  exit = true,
}: TreemapTooltipProps) {
  const context = useTreemap();
  const pointer = useTreemapPointer();
  // The panel fades out, so it needs its last content for a moment longer.
  const [last, setLast] = useState<TreemapPointer | null>(null);
  if (pointer && pointer !== last) {
    setLast(pointer);
  }
  const shown = pointer ?? last;
  const item = shown ? context.hierarchy.nodes[shown.index] : undefined;
  if (!(shown && item)) {
    return null;
  }
  const info = describeItem(context, item);
  return (
    <TooltipBox
      className={className}
      containerHeight={context.height}
      containerRef={context.containerRef}
      containerWidth={context.width}
      exit={exit}
      panelStyle={panelStyle}
      visible={pointer !== null}
      x={shown.x}
      y={shown.y}
    >
      {content ? content(info) : <DefaultContent info={info} />}
    </TooltipBox>
  );
}

TreemapTooltip.displayName = "TreemapTooltip";
