import {
  Group,
  Path,
  RoundedRect,
  Skia,
  type SkPath,
} from "@shopify/react-native-skia";
import { useMemo } from "react";
import { type SharedValue, useDerivedValue } from "react-native-reanimated";
import { HEATMAP_FADE_MS } from "./heatmap-chart";
import { type HeatmapCell, useHeatmap } from "./heatmap-context";
import { withAlpha } from "./theme";

export interface HeatmapCellsProps {
  /** Corner radius of each cell. Default: 2 (web). */
  cornerRadius?: number;
  /** Opacity of the other cells while one is touched. Default: 0.3 (web). */
  inactiveOpacity?: number;
  /** Ring around the touched cell (helps on small cells). Default: true. */
  showActiveRing?: boolean;
}

/**
 * The cell grid. Cells are batched into one path per colour per column, so
 * a full year (53 × 7) is ~53 animated groups, not 371 components. Each
 * column fades in behind the left-to-right wave.
 */
export function HeatmapCells({
  cornerRadius = 2,
  inactiveOpacity = 0.3,
  showActiveRing = true,
}: HeatmapCellsProps) {
  const {
    cells,
    columnCount,
    rowCount,
    cellSize,
    columnDelays,
    reveal,
    revealMs,
    activeIndex,
    touching,
    dim,
    theme,
  } = useHeatmap();

  const columns = useMemo(() => {
    const out: HeatmapCell[][] = Array.from({ length: columnCount }, () => []);
    for (const cell of cells) {
      if (cell) {
        out[cell.column]?.push(cell);
      }
    }
    return out;
  }, [cells, columnCount]);

  // Everything dims while touching; the touched cell is redrawn on top.
  const gridOpacity = useDerivedValue(
    () => 1 - dim.value * (1 - inactiveOpacity)
  );

  return (
    <>
      <Group opacity={gridOpacity}>
        {columns.map((column, c) => (
          <ColumnCells
            cells={column}
            delay={columnDelays[c] ?? 0}
            // Columns are positional; a data change repaints in place.
            key={c}
            radius={cornerRadius}
            reveal={reveal}
            revealMs={revealMs}
            size={cellSize}
          />
        ))}
      </Group>
      <ActiveCell
        activeIndex={activeIndex}
        cells={cells}
        count={columnCount * rowCount}
        radius={cornerRadius}
        ring={showActiveRing ? withAlpha(theme.foreground, 0.7) : null}
        size={cellSize}
        touching={touching}
      />
    </>
  );
}

function ColumnCells({
  cells,
  delay,
  size,
  radius,
  reveal,
  revealMs,
}: {
  cells: HeatmapCell[];
  delay: number;
  size: number;
  radius: number;
  reveal: SharedValue<number>;
  revealMs: number;
}) {
  const groups = useMemo(() => {
    const byColor = new Map<string, ReturnType<typeof Skia.PathBuilder.Make>>();
    const r = Math.min(radius, size / 2);
    for (const cell of cells) {
      let builder = byColor.get(cell.color);
      if (!builder) {
        builder = Skia.PathBuilder.Make();
        byColor.set(cell.color, builder);
      }
      builder.addRRect(
        Skia.RRectXY(Skia.XYWHRect(cell.x, cell.y, size, size), r, r)
      );
    }
    const out: { color: string; path: SkPath }[] = [];
    for (const [color, builder] of byColor) {
      out.push({ color, path: builder.build() });
    }
    return out;
  }, [cells, size, radius]);

  // Web: each cell eases in over 450ms (strong ease-out) once the wave
  // reaches its column. Shared values are read inline so they're tracked.
  const opacity = useDerivedValue(() => {
    const elapsed = reveal.value * revealMs;
    const t = Math.min(1, Math.max(0, (elapsed - delay) / HEATMAP_FADE_MS));
    return 1 - (1 - t) ** 3;
  });

  return (
    <Group opacity={opacity}>
      {groups.map((g) => (
        <Path color={g.color} key={g.color} path={g.path} />
      ))}
    </Group>
  );
}

function ActiveCell({
  cells,
  count,
  activeIndex,
  touching,
  size,
  radius,
  ring,
}: {
  cells: (HeatmapCell | undefined)[];
  count: number;
  activeIndex: SharedValue<number>;
  touching: SharedValue<number>;
  size: number;
  radius: number;
  ring: string | null;
}) {
  const lookup = useMemo(() => {
    const xs: number[] = new Array(count).fill(-100);
    const ys: number[] = new Array(count).fill(-100);
    const colors: string[] = new Array(count).fill("#00000000");
    for (const cell of cells) {
      if (cell) {
        xs[cell.index] = cell.x;
        ys[cell.index] = cell.y;
        colors[cell.index] = cell.color;
      }
    }
    return { xs, ys, colors };
  }, [cells, count]);
  const { xs, ys, colors } = lookup;

  const x = useDerivedValue(() => xs[activeIndex.value] ?? -100);
  const y = useDerivedValue(() => ys[activeIndex.value] ?? -100);
  const color = useDerivedValue(() => colors[activeIndex.value] ?? "#00000000");
  const opacity = useDerivedValue(() =>
    touching.value === 1 && activeIndex.value >= 0 ? 1 : 0
  );
  const ringX = useDerivedValue(() => (xs[activeIndex.value] ?? -100) - 1.5);
  const ringY = useDerivedValue(() => (ys[activeIndex.value] ?? -100) - 1.5);
  const r = Math.min(radius, size / 2);

  return (
    <Group opacity={opacity}>
      <RoundedRect color={color} height={size} r={r} width={size} x={x} y={y} />
      {ring ? (
        <RoundedRect
          color={ring}
          height={size + 3}
          r={r + 1.5}
          strokeWidth={1.5}
          style="stroke"
          width={size + 3}
          x={ringX}
          y={ringY}
        />
      ) : null}
    </Group>
  );
}
