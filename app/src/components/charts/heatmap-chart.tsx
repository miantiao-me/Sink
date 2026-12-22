import { Canvas, matchFont } from "@shopify/react-native-skia";
import {
  Children,
  isValidElement,
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  type LayoutChangeEvent,
  Platform,
  type StyleProp,
  useColorScheme,
  View,
  type ViewStyle,
} from "react-native";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import {
  Easing,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { Margin } from "./chart-context";
import {
  type HeatmapCell,
  type HeatmapColumn,
  HeatmapContext,
  type HeatmapContextValue,
  type HeatmapFonts,
  type HeatmapLevelColors,
  heatmapLevel,
  heatmapRamp,
} from "./heatmap-context";
import { EASE_IN_OUT } from "./motion";
import { type ChartTheme, darkChartTheme, lightChartTheme } from "./theme";

export interface HeatmapChartProps {
  /** One entry per column (week) with its row bins (days). Same as web. */
  data: HeatmapColumn[];
  /** Default: top 20 (month labels), left 30 (day labels), right 2, bottom 0. */
  margin?: Partial<Margin>;
  /** Gap between cells in px. Default: 2. */
  gap?: number;
  /** Fixed cell step in px (cell + gap). Default: fit the width. */
  binSize?: number;
  /** Base colour for the Less → More ramp. Default: theme primary. */
  color?: string;
  /** Explicit five-level ramp; overrides `color`. */
  levelColors?: HeatmapLevelColors;
  /** Map a count to a level 0–4. Default: web thresholds (0, 1, 2, 3, 4+). */
  levelFor?: (count: number) => number;
  /** Column-wave enter. Default: true. */
  animate?: boolean;
  /** Wave sweep across the columns in ms. Default: 1100 (web). */
  animationDuration?: number;
  /** Override resolved light/dark tokens. */
  theme?: Partial<ChartTheme>;
  /** JS-thread callback when the touched cell changes; `null` on release. */
  onActiveIndexChange?: (index: number | null) => void;
  /** Same as `onActiveIndexChange`, with the cell. */
  onActiveCellChange?: (cell: HeatmapCell | null) => void;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}

const DEFAULT_MARGIN: Margin = { top: 20, right: 2, bottom: 0, left: 30 };
/** Space reserved under the grid when a `<HeatmapLegend>` is present. */
export const HEATMAP_LEGEND_HEIGHT = 30;
/** Web HEATMAP_ENTER_FADE_MS: each cell's soft fade behind the wavefront. */
export const HEATMAP_FADE_MS = 450;
/** Web cell opacity transition while hovering. */
const DIM_MS = 150;

const fontFamily = Platform.select({
  ios: "Helvetica Neue",
  default: "sans-serif",
});

// Web sweep ease (line chart reveal curve), evaluated on the JS thread.
const sweepEase = Easing.bezierFn(0.85, 0, 0.15, 1);

function hasLegend(children: ReactNode): boolean {
  let found = false;
  Children.forEach(children, (child) => {
    if (!isValidElement(child) || found) {
      return;
    }
    if ((child.type as { heatmapLegend?: boolean }).heatmapLegend) {
      found = true;
      return;
    }
    const nested = (child.props as { children?: ReactNode }).children;
    if (nested && hasLegend(nested)) {
      found = true;
    }
  });
  return found;
}

/**
 * GitHub-style contribution grid drawn in Skia. Compose with
 * `<HeatmapCells>`, `<HeatmapXAxis>`, `<HeatmapYAxis>`, `<HeatmapLegend>`
 * and `<HeatmapTooltip>`. Touch a cell to inspect it; drag to move across
 * cells (a vertical drag that starts first scrolls the page).
 */
export function HeatmapChart({
  data,
  margin: marginProp,
  gap = 2,
  binSize = 0,
  color,
  levelColors: levelColorsProp,
  levelFor = heatmapLevel,
  animate = true,
  animationDuration = 1100,
  theme: themeOverride,
  onActiveIndexChange,
  onActiveCellChange,
  style,
  children,
}: HeatmapChartProps) {
  const scheme = useColorScheme();
  const reducedMotion = useReducedMotion();
  const [width, setWidth] = useState(0);

  const theme = useMemo(
    () => ({
      ...(scheme === "dark" ? darkChartTheme : lightChartTheme),
      ...themeOverride,
    }),
    [scheme, themeOverride]
  );
  const margin = useMemo(
    () => ({ ...DEFAULT_MARGIN, ...marginProp }),
    [marginProp]
  );
  const fonts = useMemo<HeatmapFonts>(
    () => ({
      axis: matchFont({ fontFamily, fontSize: 10, fontWeight: "500" }),
      tooltip: matchFont({ fontFamily, fontSize: 13, fontWeight: "400" }),
      tooltipStrong: matchFont({ fontFamily, fontSize: 13, fontWeight: "600" }),
    }),
    []
  );
  const levelColors = useMemo(
    () =>
      levelColorsProp ??
      heatmapRamp(color ?? theme.linePrimary, scheme === "dark"),
    [levelColorsProp, color, theme.linePrimary, scheme]
  );

  const columnCount = data.length;
  const rowCount = useMemo(
    () =>
      Math.max(
        1,
        ...data.map((c) =>
          Math.max(c.bins.length, ...c.bins.map((b) => (b.bin ?? 0) + 1))
        )
      ),
    [data]
  );
  const legend = hasLegend(children);

  const innerWidth = Math.max(0, width - margin.left - margin.right);
  let step = binSize;
  if (step <= 0) {
    step = columnCount > 0 ? innerWidth / columnCount : 0;
  }
  const cellSize = Math.max(0, step - gap);
  const gridBottom = margin.top + rowCount * step - gap;
  const height =
    width > 0
      ? Math.ceil(
          gridBottom + margin.bottom + (legend ? HEATMAP_LEGEND_HEIGHT : 4)
        )
      : 0;

  const cells = useMemo(() => {
    const out: (HeatmapCell | undefined)[] = new Array(columnCount * rowCount);
    data.forEach((column, c) => {
      column.bins.forEach((b, k) => {
        const row = Number.isFinite(b.bin) ? b.bin : k;
        if (row < 0 || row >= rowCount) {
          return;
        }
        const index = c * rowCount + row;
        const level = Math.max(0, Math.min(4, levelFor(b.count)));
        out[index] = {
          index,
          column: c,
          row,
          x: margin.left + c * step,
          y: margin.top + row * step,
          count: b.count,
          date: b.date,
          level,
          color: levelColors[level] ?? levelColors[0],
        };
      });
    });
    return out;
  }, [data, columnCount, rowCount, levelFor, levelColors, margin, step]);

  const columnDelays = useMemo(
    () =>
      Array.from({ length: columnCount }, (_, c) =>
        columnCount > 1
          ? animationDuration * sweepEase(c / (columnCount - 1))
          : 0
      ),
    [columnCount, animationDuration]
  );
  const revealMs = animationDuration + HEATMAP_FADE_MS;
  const animated = animate && !reducedMotion;

  const reveal = useSharedValue(animated ? 0 : 1);
  const activeIndex = useSharedValue(-1);
  const touching = useSharedValue(0);
  const dim = useSharedValue(0);

  const started = useRef(false);
  useEffect(() => {
    if (width === 0 || started.current) {
      return;
    }
    started.current = true;
    reveal.value = animated
      ? withTiming(1, { duration: revealMs, easing: Easing.linear })
      : 1;
  }, [width, animated, revealMs, reveal]);

  const onIndexRef = useRef(onActiveIndexChange);
  onIndexRef.current = onActiveIndexChange;
  const onCellRef = useRef(onActiveCellChange);
  onCellRef.current = onActiveCellChange;
  const cellsRef = useRef(cells);
  cellsRef.current = cells;
  const notify = useCallback((index: number) => {
    const cell = index < 0 ? null : (cellsRef.current[index] ?? null);
    onIndexRef.current?.(index < 0 ? null : index);
    onCellRef.current?.(cell);
  }, []);

  // Worklet-friendly copies of the layout.
  const present = useMemo(() => cells.map((c) => c !== undefined), [cells]);
  const left = margin.left;
  const top = margin.top;
  const dimMs = reducedMotion ? 0 : DIM_MS;

  const locate = (x: number, y: number) => {
    "worklet";
    if (step <= 0 || columnCount === 0) {
      return;
    }
    const c = Math.min(
      columnCount - 1,
      Math.max(0, Math.floor((x - left) / step))
    );
    const r = Math.min(rowCount - 1, Math.max(0, Math.floor((y - top) / step)));
    const i = c * rowCount + r;
    // Empty slots (partial first/last week) keep the previous cell.
    if (!present[i] || i === activeIndex.value) {
      return;
    }
    activeIndex.value = i;
    scheduleOnRN(notify, i);
  };

  // Touch down shows the cell at once; horizontal drags scrub (and then
  // move freely in 2D); a vertical drag that starts first fails so the page
  // scrolls. Same thresholds as the line / bar charts.
  const gesture = usePanGesture({
    maxPointers: 1,
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onBegin: (e) => {
      "worklet";
      activeIndex.value = -1;
      locate(e.x, e.y);
      if (activeIndex.value >= 0) {
        touching.value = 1;
        dim.value = withTiming(1, { duration: dimMs, easing: EASE_IN_OUT });
      }
    },
    onUpdate: (e) => {
      "worklet";
      locate(e.x, e.y);
      if (activeIndex.value >= 0 && touching.value === 0) {
        touching.value = 1;
        dim.value = withTiming(1, { duration: dimMs, easing: EASE_IN_OUT });
      }
    },
    onFinalize: () => {
      "worklet";
      touching.value = 0;
      dim.value = withTiming(0, { duration: dimMs, easing: EASE_IN_OUT });
      scheduleOnRN(notify, -1);
    },
  });

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setWidth(Math.round(e.nativeEvent.layout.width));
  }, []);

  const ctx: HeatmapContextValue = {
    data,
    width,
    height,
    margin,
    columnCount,
    rowCount,
    step,
    cellSize,
    gap,
    gridBottom,
    cells,
    levelColors,
    theme,
    fonts,
    reducedMotion,
    animationDuration,
    reveal,
    revealMs,
    columnDelays,
    activeIndex,
    touching,
    dim,
  };

  return (
    <View onLayout={onLayout} style={[{ width: "100%", minHeight: 1 }, style]}>
      {width > 0 && height > 0 ? (
        <GestureDetector gesture={gesture}>
          <Canvas style={{ width, height }}>
            {/* Context doesn't cross the Skia reconciler, so re-provide it. */}
            <HeatmapContext.Provider value={ctx}>
              {children}
            </HeatmapContext.Provider>
          </Canvas>
        </GestureDetector>
      ) : null}
    </View>
  );
}
