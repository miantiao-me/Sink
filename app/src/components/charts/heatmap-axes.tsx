import { Group, Text } from "@shopify/react-native-skia";
import { useMemo } from "react";
import { useDerivedValue } from "react-native-reanimated";
import { useHeatmap } from "./heatmap-context";

/** Axis labels fade in over the start of the wave. */
const LABEL_FADE_MS = 300;
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export interface HeatmapXAxisProps {
  /** Default: short month ("Jan"). */
  formatLabel?: (monthStart: Date) => string;
  color?: string;
}

function useLabelOpacity() {
  const { reveal, revealMs } = useHeatmap();
  return useDerivedValue(() =>
    Math.min(1, (reveal.value * revealMs) / LABEL_FADE_MS)
  );
}

/**
 * Month labels above the first column of each month (web: the column holding
 * the 1st, else the column's first day). Labels that would collide are dropped.
 */
export function HeatmapXAxis({ formatLabel, color }: HeatmapXAxisProps) {
  const { data, margin, step, width, theme, fonts } = useHeatmap();
  const opacity = useLabelOpacity();

  const ticks = useMemo(() => {
    const format =
      formatLabel ??
      ((d: Date) => d.toLocaleDateString("en-US", { month: "short" }));
    const out: { key: string; label: string; x: number }[] = [];
    let lastKey = "";
    let lastRight = Number.NEGATIVE_INFINITY;
    data.forEach((column, c) => {
      const first = column.bins.find((b) => b.date?.getDate() === 1)?.date;
      const anchor =
        first ??
        (column.bins[0]?.date
          ? new Date(
              column.bins[0].date.getFullYear(),
              column.bins[0].date.getMonth(),
              1
            )
          : null);
      if (!anchor) {
        return;
      }
      const key = `${anchor.getFullYear()}-${anchor.getMonth()}`;
      if (key === lastKey) {
        return;
      }
      lastKey = key;
      const label = format(anchor);
      const w = fonts.axis.getTextWidth(label);
      const x = margin.left + c * step;
      if (x < lastRight + 4 || x + w > width) {
        return;
      }
      lastRight = x + w;
      out.push({ key, label, x });
    });
    return out;
  }, [data, formatLabel, fonts.axis, margin.left, step, width]);

  const y = margin.top - 7;
  return (
    <Group opacity={opacity}>
      {ticks.map((t) => (
        <Text
          color={color ?? theme.label}
          font={fonts.axis}
          key={t.key}
          text={t.label}
          x={t.x}
          y={y}
        />
      ))}
    </Group>
  );
}

export interface HeatmapYAxisProps {
  /** Row labels. Default: Sun … Sat. */
  labels?: string[];
  /** Which rows get a label. Default: "odd" (Mon, Wed, Fri — web). */
  tickFilter?: "all" | "odd" | "even";
  /** "initial" shows the first letter (Mon → M). Default: "full". */
  labelFormat?: "full" | "initial";
  color?: string;
}

/** Row labels in the left margin, vertically centred on each row. */
export function HeatmapYAxis({
  labels = DAY_LABELS,
  tickFilter = "odd",
  labelFormat = "full",
  color,
}: HeatmapYAxisProps) {
  const { rowCount, margin, step, cellSize, theme, fonts } = useHeatmap();
  const opacity = useLabelOpacity();

  const ticks = useMemo(() => {
    const out: { row: number; label: string }[] = [];
    for (let row = 0; row < rowCount; row++) {
      const show =
        tickFilter === "all" ||
        (tickFilter === "odd" ? row % 2 === 1 : row % 2 === 0);
      const raw = labels[row];
      if (show && raw) {
        out.push({
          row,
          label: labelFormat === "initial" ? raw.charAt(0) : raw,
        });
      }
    }
    return out;
  }, [rowCount, labels, tickFilter, labelFormat]);

  const baseline = fonts.axis.getSize() * 0.36;
  return (
    <Group opacity={opacity}>
      {ticks.map((t) => (
        <Text
          color={color ?? theme.label}
          font={fonts.axis}
          key={t.row}
          text={t.label}
          x={2}
          y={margin.top + t.row * step + cellSize / 2 + baseline}
        />
      ))}
    </Group>
  );
}
