"use client";

import type { ReactNode } from "react";
import { intFmt } from "../chart-formatters";
import { CursorTooltipBox } from "../tooltip/cursor-tooltip-box";
import { TooltipContent, type TooltipRow } from "../tooltip/tooltip-content";
import {
  TOOLTIP_HIDE_DELAY_MS,
  useDelayedTooltipData,
} from "../tooltip/use-delayed-tooltip-data";
import {
  type GlobeFeature,
  type GlobeMarkerData,
  useGlobeInteraction,
  useGlobeStable,
} from "./globe-context";

export interface GlobeTooltipProps {
  /** Custom content for a hovered region. */
  content?: (props: { feature: GlobeFeature; index: number }) => ReactNode;
  /** Custom content for a hovered marker. */
  markerContent?: (marker: GlobeMarkerData) => ReactNode;
  /** Value formatter. Default: integer with grouping */
  formatValue?: (value: number) => string;
  /** Display name for a region. Default: `feature.properties.name` */
  getFeatureName?: (feature: GlobeFeature, index: number) => string;
  /** Value for a region; `undefined` shows the name only. */
  getFeatureValue?: (
    feature: GlobeFeature,
    index: number
  ) => number | undefined;
  /** Label for the region value row. Default: "Value" */
  valueLabel?: string;
  /** Label for the marker value row. Default: "Value" */
  markerValueLabel?: string;
  className?: string;
  /** Inline styles for the tooltip panel. */
  panelStyle?: React.CSSProperties;
  /** Panel background. Default: `var(--chart-tooltip-background)` */
  backgroundColor?: string;
  /** Fade the panel out when hover ends. Default: true */
  exit?: boolean;
  /** Grace period before hiding (ms), bridging border gaps. Default: 120 */
  hideDelay?: number;
}

function valueRows(
  value: number | undefined,
  label: string,
  format: (value: number) => string
): TooltipRow[] {
  if (value === undefined) {
    return [];
  }
  return [{ color: "var(--chart-1)", label, value: format(value) }];
}

export function GlobeTooltip({
  content,
  markerContent,
  formatValue = intFmt,
  getFeatureName,
  getFeatureValue,
  valueLabel = "Value",
  markerValueLabel = "Value",
  className = "",
  panelStyle,
  backgroundColor,
  exit = true,
  hideDelay = TOOLTIP_HIDE_DELAY_MS,
}: GlobeTooltipProps) {
  const { containerRef, features } = useGlobeStable();
  const { hoveredFeatureIndex, hoveredMarker, dragging } =
    useGlobeInteraction();
  // Pass the (stable) item, not its index: index 0 would read as "no data".
  const hoveredItem =
    dragging || hoveredFeatureIndex === null
      ? null
      : (features[hoveredFeatureIndex] ?? null);
  const item = useDelayedTooltipData(hoveredItem, 0, hideDelay);
  const featureIndex = item ? features.indexOf(item) : null;
  const marker = useDelayedTooltipData(
    dragging ? null : hoveredMarker,
    0,
    hideDelay
  );

  let body: ReactNode = null;
  if (marker) {
    body = markerContent ? (
      markerContent(marker)
    ) : (
      <TooltipContent
        rows={valueRows(marker.value, markerValueLabel, formatValue)}
        title={marker.label}
      />
    );
  } else if (item && featureIndex !== null && featureIndex >= 0) {
    const { feature } = item;
    body = content ? (
      content({ feature, index: featureIndex })
    ) : (
      <TooltipContent
        rows={valueRows(
          getFeatureValue?.(feature, featureIndex),
          valueLabel,
          formatValue
        )}
        title={String(
          getFeatureName?.(feature, featureIndex) ??
            feature.properties?.name ??
            `Feature ${featureIndex}`
        )}
      />
    );
  }

  return (
    <CursorTooltipBox
      backgroundColor={backgroundColor}
      className={className}
      containerRef={containerRef}
      exit={exit}
      panelStyle={panelStyle}
      visible={body !== null}
    >
      {body}
    </CursorTooltipBox>
  );
}

GlobeTooltip.displayName = "GlobeTooltip";
