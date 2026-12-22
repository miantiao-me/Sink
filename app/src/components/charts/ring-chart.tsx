import { Canvas, Group, matchFont } from "@shopify/react-native-skia";
import {
  Children,
  isValidElement,
  type ReactNode,
  useCallback,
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
import { useReducedMotion, useSharedValue } from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import {
  RING_TRACK,
  RingContext,
  type RingContextValue,
  type RingData,
  ringPalette,
} from "./ring-context";
import { ringIndexAt } from "./ring-geometry";
import { RING_GRID_PADDING, RingGrid } from "./ring-grid";
import { type ChartTheme, darkChartTheme, lightChartTheme } from "./theme";

export interface RingChartProps {
  /** One entry per ring, innermost first. */
  data: RingData[];
  /** Fixed square size in px. Default: the container width. */
  size?: number;
  /** Ring stroke width. Default: 12. */
  strokeWidth?: number;
  /** Gap between rings. Default: 6. */
  ringGap?: number;
  /** Inner radius of the innermost ring. Default: 60. */
  baseInnerRadius?: number;
  /** Clear space around the outer ring. Default: 8, or 32 with a `RingGrid`. */
  padding?: number;
  /** Start angle in radians, 0 at 12 o'clock, clockwise. Default: -π/2 (web). */
  startAngle?: number;
  /** End angle in radians. Default: 3π/2 (full circle). */
  endAngle?: number;
  /** Enter duration in ms. Default: 1100 (matches web). */
  animationDuration?: number;
  /** Override resolved light/dark tokens. */
  theme?: Partial<ChartTheme>;
  /** Track colour behind each ring. Default: theme border. */
  trackColor?: string;
  /** JS-thread callback when the touched ring changes; `null` on release. */
  onActiveIndexChange?: (index: number | null) => void;
  style?: StyleProp<ViewStyle>;
  /** `Ring`, `RingGrid`, `RingLabels`, `RingCenter`. */
  children: ReactNode;
}

const fontFamily = Platform.select({
  ios: "Helvetica Neue",
  default: "sans-serif",
});

function hasRingGrid(children: ReactNode): boolean {
  let found = false;
  Children.forEach(children, (child) => {
    if (isValidElement(child) && child.type === RingGrid) {
      found = true;
    }
  });
  return found;
}

/**
 * Concentric progress rings. Touch a ring to highlight it (the others dim
 * and `RingCenter` shows its value); release to show the total.
 */
export function RingChart({
  data,
  size: sizeProp,
  strokeWidth: strokeWidthProp = 12,
  ringGap: ringGapProp = 6,
  baseInnerRadius: baseInnerRadiusProp = 60,
  padding: paddingProp,
  startAngle = -Math.PI / 2,
  endAngle = (3 * Math.PI) / 2,
  animationDuration = 1100,
  theme: themeOverride,
  trackColor: trackColorProp,
  onActiveIndexChange,
  style,
  children,
}: RingChartProps) {
  const scheme = useColorScheme();
  const reducedMotion = useReducedMotion();
  const [measured, setMeasured] = useState(0);
  const size = sizeProp ?? measured;
  const center = size / 2;

  const theme = useMemo(
    () => ({
      ...(scheme === "dark" ? darkChartTheme : lightChartTheme),
      ...themeOverride,
    }),
    [scheme, themeOverride]
  );
  const trackColor =
    trackColorProp ?? (scheme === "dark" ? RING_TRACK.dark : RING_TRACK.light);

  // Fit the design radii into the canvas, like web.
  const padding =
    paddingProp ?? (hasRingGrid(children) ? RING_GRID_PADDING : 8);
  const count = data.length;
  const designOuter =
    baseInnerRadiusProp +
    Math.max(0, count - 1) * (strokeWidthProp + ringGapProp) +
    strokeWidthProp;
  const scale =
    designOuter > 0 ? Math.min(1, (center - padding) / designOuter) : 1;
  const strokeWidth = strokeWidthProp * scale;
  const ringGap = ringGapProp * scale;
  const baseInnerRadius = baseInnerRadiusProp * scale;

  const palette = useMemo(() => ringPalette(theme), [theme]);
  const getColor = useCallback(
    (index: number) =>
      data[index]?.color ?? palette[index % palette.length] ?? "#6366f1",
    [data, palette]
  );
  const getRingRadii = useCallback(
    (index: number) => {
      const innerRadius = baseInnerRadius + index * (strokeWidth + ringGap);
      return { innerRadius, outerRadius: innerRadius + strokeWidth };
    },
    [baseInnerRadius, strokeWidth, ringGap]
  );
  const totalValue = useMemo(
    () => data.reduce((sum, d) => sum + d.value, 0),
    [data]
  );
  const labelSize = Math.min(12, Math.max(9, (strokeWidth + ringGap) * 0.6));
  const fonts = useMemo(
    () => ({
      label: matchFont({ fontFamily, fontSize: labelSize, fontWeight: "500" }),
    }),
    [labelSize]
  );

  const activeIndex = useSharedValue(-1);

  const onIndexRef = useRef(onActiveIndexChange);
  onIndexRef.current = onActiveIndexChange;
  const notify = useCallback((index: number) => {
    onIndexRef.current?.(index < 0 ? null : index);
  }, []);

  const hit = (x: number, y: number) => {
    "worklet";
    const i = ringIndexAt(
      x - center,
      y - center,
      count,
      baseInnerRadius,
      strokeWidth,
      ringGap,
      startAngle,
      endAngle
    );
    if (i !== activeIndex.value) {
      activeIndex.value = i;
      scheduleOnRN(notify, i);
    }
  };

  // Touch down highlights; drag across rings switches; vertical drags still
  // scroll the page (the gesture fails and the highlight clears).
  const touch = usePanGesture({
    maxPointers: 1,
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onTouchesDown: (e) => {
      "worklet";
      const t = e.allTouches[0];
      if (t) {
        hit(t.x, t.y);
      }
    },
    onTouchesMove: (e) => {
      "worklet";
      const t = e.allTouches[0];
      if (t) {
        hit(t.x, t.y);
      }
    },
    onFinalize: () => {
      "worklet";
      if (activeIndex.value !== -1) {
        activeIndex.value = -1;
        scheduleOnRN(notify, -1);
      }
    },
  });

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setMeasured(Math.round(e.nativeEvent.layout.width));
  }, []);

  const ctx: RingContextValue = {
    data,
    size,
    strokeWidth,
    ringGap,
    baseInnerRadius,
    startAngle,
    endAngle,
    totalValue,
    getRingRadii,
    getColor,
    trackColor,
    theme,
    fonts,
    animationDuration,
    reducedMotion,
    activeIndex,
  };

  return (
    <View
      onLayout={sizeProp === undefined ? onLayout : undefined}
      style={[
        sizeProp === undefined
          ? { width: "100%", aspectRatio: 1 }
          : { width: sizeProp, height: sizeProp },
        { alignSelf: "center" },
        style,
      ]}
    >
      {size > 10 ? (
        <GestureDetector gesture={touch}>
          <Canvas style={{ width: size, height: size }}>
            {/* Context doesn't cross the Skia reconciler, so re-provide it. */}
            <RingContext.Provider value={ctx}>
              <Group
                transform={[{ translateX: center }, { translateY: center }]}
              >
                {children}
              </Group>
            </RingContext.Provider>
          </Canvas>
        </GestureDetector>
      ) : null}
    </View>
  );
}
