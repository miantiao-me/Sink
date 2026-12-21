import { Group, RoundedRect, Text } from "@shopify/react-native-skia";
import { type SharedValue, useDerivedValue } from "react-native-reanimated";
import { useHeatmap } from "./heatmap-context";

export interface HeatmapLegendProps {
  /** Default: "Less". */
  lessLabel?: string;
  /** Default: "More". */
  moreLabel?: string;
  /** Swatch size in px. Default: 10. */
  cellSize?: number;
  /** Gap between swatches in px. Default: 3. */
  gap?: number;
  /** Default: 2. */
  cornerRadius?: number;
  /** Default: "end" (web). */
  align?: "start" | "center" | "end";
  /** Dim the other levels while a cell is touched. Default: true. */
  highlightActive?: boolean;
}

/**
 * Less ■■■■■ More, under the grid. `<HeatmapChart>` reserves the space when
 * this is one of its children.
 */
function HeatmapLegendImpl({
  lessLabel = "Less",
  moreLabel = "More",
  cellSize = 10,
  gap = 3,
  cornerRadius = 2,
  align = "end",
  highlightActive = true,
}: HeatmapLegendProps) {
  const {
    width,
    margin,
    gridBottom,
    levelColors,
    theme,
    fonts,
    cells,
    activeIndex,
    touching,
    reveal,
  } = useHeatmap();

  const lessW = fonts.axis.getTextWidth(lessLabel);
  const moreW = fonts.axis.getTextWidth(moreLabel);
  const swatchesW =
    levelColors.length * cellSize + (levelColors.length - 1) * gap;
  const total = lessW + 6 + swatchesW + 6 + moreW;
  const plotLeft = margin.left;
  const plotRight = width - margin.right;
  let x0 = plotRight - total;
  if (align === "start") {
    x0 = plotLeft;
  } else if (align === "center") {
    x0 = (plotLeft + plotRight - total) / 2;
  }
  const top = gridBottom + 12;
  const textY = top + cellSize / 2 + fonts.axis.getSize() * 0.36;
  const levels = cells.map((c) => c?.level ?? -1);

  const opacity = useDerivedValue(() => Math.min(1, reveal.value * 2));

  return (
    <Group opacity={opacity}>
      <Text
        color={theme.label}
        font={fonts.axis}
        text={lessLabel}
        x={x0}
        y={textY}
      />
      {levelColors.map((color, level) => (
        <Swatch
          activeIndex={activeIndex}
          color={color}
          enabled={highlightActive}
          key={level}
          level={level}
          levels={levels}
          radius={cornerRadius}
          size={cellSize}
          touching={touching}
          x={x0 + lessW + 6 + level * (cellSize + gap)}
          y={top}
        />
      ))}
      <Text
        color={theme.label}
        font={fonts.axis}
        text={moreLabel}
        x={x0 + lessW + 6 + swatchesW + 6}
        y={textY}
      />
    </Group>
  );
}

function Swatch({
  x,
  y,
  size,
  radius,
  color,
  level,
  levels,
  enabled,
  activeIndex,
  touching,
}: {
  x: number;
  y: number;
  size: number;
  radius: number;
  color: string;
  level: number;
  levels: number[];
  enabled: boolean;
  activeIndex: SharedValue<number>;
  touching: SharedValue<number>;
}) {
  // The touched cell's level stays solid; the rest dim (web legend hover).
  const opacity = useDerivedValue(() => {
    if (!enabled || touching.value === 0 || activeIndex.value < 0) {
      return 1;
    }
    return levels[activeIndex.value] === level ? 1 : 0.3;
  });
  return (
    <RoundedRect
      color={color}
      height={size}
      opacity={opacity}
      r={radius}
      width={size}
      x={x}
      y={y}
    />
  );
}

export const HeatmapLegend = Object.assign(HeatmapLegendImpl, {
  heatmapLegend: true as const,
});
