import {
  Circle,
  Group,
  Rect,
  RoundedRect,
  Shadow,
  Text,
} from "@shopify/react-native-skia";
import { useMemo } from "react";
import {
  useAnimatedReaction,
  useDerivedValue,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import {
  formatHeatmapCount,
  formatHeatmapDate,
  useHeatmap,
} from "./heatmap-context";
import { PANEL_FADE_MS } from "./motion";
import { DEFAULT_CHART_SPRINGS, type SpringConfig, toSpring } from "./theme";

export interface HeatmapTooltipProps {
  /** Header. Default: `Jan 5th 2026`. */
  formatDate?: (date: Date) => string;
  /** Muted line under the header. Default: weekday. Return "" to hide. */
  formatSubtitle?: (date: Date) => string;
  /** Body line. Default: `3 contributions`. */
  formatLabel?: (count: number, date: Date) => string;
  /** Panel follow spring. Default: the ChartTooltip panel spring. */
  spring?: SpringConfig;
}

// ChartTooltip panel metrics (web TooltipContent).
const PAD_X = 12;
const HEADER_H = 44;
const HEADER_H_SINGLE = 32;
const BODY_H = 34;
const ROW_DOT = 8;
const LABEL_GAP = 8;
const RADIUS = 12;
/** Gap between the touched cell and the panel. */
const OFFSET = 14;
const EDGE = 2;

const weekday = (d: Date) => d.toLocaleDateString("en-US", { weekday: "long" });

/**
 * Floating panel beside the touched cell (the finger covers what's under
 * it), flipping sides near the edge and clamped inside the canvas. Same
 * look as `ChartTooltip`'s panel; texts swap on the UI thread.
 */
export function HeatmapTooltip({
  formatDate = formatHeatmapDate,
  formatSubtitle = weekday,
  formatLabel = formatHeatmapCount,
  spring,
}: HeatmapTooltipProps) {
  const {
    cells,
    width,
    height,
    cellSize,
    theme,
    fonts,
    activeIndex,
    touching,
    reducedMotion,
  } = useHeatmap();

  const table = useMemo(() => {
    const n = cells.length;
    const titles: string[] = new Array(n).fill("");
    const subtitles: string[] = new Array(n).fill("");
    const labels: string[] = new Array(n).fill("");
    const colors: string[] = new Array(n).fill("#00000000");
    const xs: number[] = new Array(n).fill(0);
    const ys: number[] = new Array(n).fill(0);
    let widest = 0;
    let hasSubtitle = false;
    for (const cell of cells) {
      if (!cell) {
        continue;
      }
      const i = cell.index;
      titles[i] = formatDate(cell.date);
      subtitles[i] = formatSubtitle(cell.date);
      labels[i] = formatLabel(cell.count, cell.date);
      colors[i] = cell.color;
      xs[i] = cell.x;
      ys[i] = cell.y;
      hasSubtitle ||= subtitles[i] !== "";
      widest = Math.max(
        widest,
        fonts.tooltipStrong.getTextWidth(titles[i] ?? ""),
        fonts.tooltip.getTextWidth(subtitles[i] ?? ""),
        ROW_DOT + LABEL_GAP + fonts.tooltip.getTextWidth(labels[i] ?? "")
      );
    }
    return {
      titles,
      subtitles,
      labels,
      colors,
      xs,
      ys,
      hasSubtitle,
      panelWidth: Math.ceil(Math.max(140, widest + PAD_X * 2)),
    };
  }, [cells, formatDate, formatSubtitle, formatLabel, fonts]);

  const { titles, subtitles, labels, colors, xs, ys, panelWidth } = table;
  const headerH = table.hasSubtitle ? HEADER_H : HEADER_H_SINGLE;
  const panelHeight = headerH + BODY_H;
  const follow = toSpring(spring ?? DEFAULT_CHART_SPRINGS.tooltipBox);

  const boxX = useSharedValue(0);
  const boxY = useSharedValue(0);
  const visible = useSharedValue(0);

  useAnimatedReaction(
    () => [activeIndex.value, touching.value] as const,
    ([i, touch], prev) => {
      if (i < 0) {
        return;
      }
      const cx = xs[i] ?? 0;
      const cy = ys[i] ?? 0;
      const right = cx + cellSize + OFFSET;
      const x =
        right + panelWidth <= width - EDGE
          ? right
          : Math.max(EDGE, cx - OFFSET - panelWidth);
      const y = Math.min(
        Math.max(EDGE, cy + cellSize / 2 - panelHeight / 2),
        Math.max(EDGE, height - panelHeight - EDGE)
      );
      // Jump on first show; follow with the panel spring after.
      const jump = reducedMotion || prev === null || prev[1] === 0;
      boxX.value = jump ? x : withSpring(x, follow);
      boxY.value = jump ? y : withSpring(y, follow);
      if (touch !== (prev?.[1] ?? 0)) {
        visible.value = withTiming(touch, {
          duration: reducedMotion ? 0 : PANEL_FADE_MS,
        });
      }
    }
  );

  const transform = useDerivedValue(() => [
    { translateX: boxX.value },
    { translateY: boxY.value },
  ]);
  const title = useDerivedValue(() => titles[activeIndex.value] ?? "");
  const subtitle = useDerivedValue(() => subtitles[activeIndex.value] ?? "");
  const label = useDerivedValue(() => labels[activeIndex.value] ?? "");
  const dot = useDerivedValue(() => colors[activeIndex.value] ?? "#00000000");

  const titleY = table.hasSubtitle ? 19 : HEADER_H_SINGLE / 2 + 4.5;
  const bodyMid = headerH + BODY_H / 2;

  return (
    <Group opacity={visible} transform={transform}>
      <RoundedRect
        color={theme.tooltipBackground}
        height={panelHeight}
        r={RADIUS}
        width={panelWidth}
        x={0}
        y={0}
      >
        <Shadow blur={12} color="rgba(0,0,0,0.10)" dx={0} dy={4} />
      </RoundedRect>
      <RoundedRect
        color={theme.tooltipBorder}
        height={panelHeight - 1}
        r={RADIUS - 0.5}
        strokeWidth={1}
        style="stroke"
        width={panelWidth - 1}
        x={0.5}
        y={0.5}
      />
      <Text
        color={theme.tooltipForeground}
        font={fonts.tooltipStrong}
        text={title}
        x={PAD_X}
        y={titleY}
      />
      {table.hasSubtitle ? (
        <Text
          color={theme.tooltipMuted}
          font={fonts.tooltip}
          text={subtitle}
          x={PAD_X}
          y={36}
        />
      ) : null}
      <Rect
        color={theme.tooltipBorder}
        height={1}
        width={panelWidth}
        x={0}
        y={headerH}
      />
      <Circle
        color={dot}
        cx={PAD_X + ROW_DOT / 2}
        cy={bodyMid}
        r={ROW_DOT / 2}
      />
      <Text
        color={theme.tooltipForeground}
        font={fonts.tooltip}
        text={label}
        x={PAD_X + ROW_DOT + LABEL_GAP}
        y={bodyMid + 4.5}
      />
    </Group>
  );
}
