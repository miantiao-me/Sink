import { Canvas, matchFont, type SkFont } from "@shopify/react-native-skia";
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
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
  type SharedValue,
  useFrameCallback,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { scheduleOnRN } from "react-native-worklets";
import type { Margin } from "./chart-context";
import { type LivePlot, nearestTimeIndex } from "./live-math";
import { PANEL_FADE_MS } from "./motion";
import {
  type ChartSprings,
  type ChartTheme,
  DEFAULT_CHART_SPRINGS,
  darkChartTheme,
  lightChartTheme,
  toSpring,
} from "./theme";

export interface LiveLinePoint {
  /** Unix time in seconds (web). */
  time: number;
  value: number;
}

export interface LiveLineChartProps {
  /** Streaming points, oldest first. Trim old points yourself. */
  data: LiveLinePoint[];
  /** Latest value; the live tip eases toward it. */
  value: number;
  /** Visible window in seconds. Default: 30. */
  window?: number;
  /** X ticks (sets the leading offset unit). Default: 5. */
  numXTicks?: number;
  /** Empty space ahead of "now", in x-tick units. Default: 0. */
  nowOffsetUnits?: number;
  /** Hug the data (3% padding instead of 15%). Default: false. */
  exaggerate?: boolean;
  /** Per-frame easing toward the latest value and range (0–1). Default: 0.08. */
  lerpSpeed?: number;
  /** Freeze scrolling. Default: false. */
  paused?: boolean;
  margin?: Partial<Margin>;
  /** Width ÷ height. Ignored when `height` is set. Default: 1.5. */
  aspectRatio?: number;
  height?: number;
  theme?: Partial<ChartTheme>;
  springs?: Partial<ChartSprings>;
  /** JS-thread callback when the scrubbed point changes; null on release. */
  onScrubChange?: (point: LiveLinePoint | null) => void;
  style?: StyleProp<ViewStyle>;
  /** `<LiveLine>`, `<LiveGrid>`, `<LiveXAxis>`, `<LiveYAxis>`, `<LiveTooltip>`. */
  children: ReactNode;
}

export interface LiveFonts {
  axis: SkFont;
  tooltip: SkFont;
  tooltipStrong: SkFont;
  badge: SkFont;
  pill: SkFont;
}

export interface LiveChartContextValue {
  width: number;
  height: number;
  margin: Margin;
  plot: LivePlot;
  theme: ChartTheme;
  fonts: LiveFonts;
  springs: ReturnType<typeof resolveSprings>;
  reducedMotion: boolean;
  data: LiveLinePoint[];
  /** The value prop (what the badge shows). */
  value: number;
  windowMs: number;
  /** Space ahead of now, in ms. */
  leadingMs: number;
  /** One x-tick unit, in ms. */
  tickMs: number;
  numXTicks: number;

  /** Data on the UI thread: times in ms, values. */
  times: SharedValue<number[]>;
  values: SharedValue<number[]>;
  /** Wall clock the window ends at, minus the leading offset (ms). */
  nowMs: SharedValue<number>;
  /** Eased y domain. */
  yMin: SharedValue<number>;
  yMax: SharedValue<number>;
  /** Eased live value. */
  displayValue: SharedValue<number>;

  /** 1 while a finger is down (instant). */
  scrubbing: SharedValue<number>;
  /** 0 → 1 scrub UI fade. */
  scrubOpacity: SharedValue<number>;
  /** Snapped point time in ms, on the tooltip spring. */
  scrubTime: SharedValue<number>;
  /** Snapped point while scrubbing (JS state, for labels). */
  activePoint: LiveLinePoint | null;
}

const LiveChartContext = createContext<LiveChartContextValue | null>(null);

export function useLiveChart(): LiveChartContextValue {
  const ctx = useContext(LiveChartContext);
  if (!ctx) {
    throw new Error("Live chart components must be inside <LiveLineChart>.");
  }
  return ctx;
}

// Web default margin; the left gutter fits LiveYAxis labels.
const DEFAULT_MARGIN: Margin = { top: 16, right: 16, bottom: 36, left: 16 };
const LERP_SPEED = 0.08;
const FRAME_MS = 1000 / 60;

const fontFamily = Platform.select({
  ios: "Helvetica Neue",
  default: "sans-serif",
});

function resolveSprings(overrides?: Partial<ChartSprings>) {
  const merged = { ...DEFAULT_CHART_SPRINGS, ...overrides };
  return {
    tooltip: toSpring(merged.tooltip),
    tooltipBox: toSpring(merged.tooltipBox),
  };
}

/** Web `computeTargetRange`: data + live value, padded. */
function targetRange(
  data: LiveLinePoint[],
  value: number,
  exaggerate: boolean
) {
  if (data.length === 0) {
    return { lo: value - 10, hi: value + 10 };
  }
  let lo = value;
  let hi = value;
  for (const d of data) {
    lo = Math.min(lo, d.value);
    hi = Math.max(hi, d.value);
  }
  const pad =
    (hi - lo) * (exaggerate ? 0.03 : 0.15) || (exaggerate ? 0.04 : 10);
  return { lo: lo - pad, hi: hi + pad };
}

/**
 * Streaming line chart. A frame callback on the UI thread scrolls the window
 * and eases the live value and y range every frame; React only renders when
 * `data` / `value` change or the scrubbed point does.
 */
export function LiveLineChart({
  data,
  value,
  window: windowSecs = 30,
  numXTicks = 5,
  nowOffsetUnits = 0,
  exaggerate = false,
  lerpSpeed = LERP_SPEED,
  paused = false,
  margin: marginProp,
  aspectRatio = 1.5,
  height: heightProp,
  theme: themeOverride,
  springs: springsOverride,
  onScrubChange,
  style,
  children,
}: LiveLineChartProps) {
  const scheme = useColorScheme();
  const reducedMotion = useReducedMotion();
  const [width, setWidth] = useState(0);
  const height = heightProp ?? (width > 0 ? width / aspectRatio : 0);

  const theme = useMemo(
    () => ({
      ...(scheme === "dark" ? darkChartTheme : lightChartTheme),
      ...themeOverride,
    }),
    [scheme, themeOverride]
  );
  const springs = useMemo(
    () => resolveSprings(springsOverride),
    [springsOverride]
  );
  const margin = useMemo(
    () => ({ ...DEFAULT_MARGIN, ...marginProp }),
    [marginProp]
  );
  const plot = useMemo<LivePlot>(
    () => ({
      left: margin.left,
      right: Math.max(margin.left + 1, width - margin.right),
      top: margin.top,
      bottom: Math.max(margin.top + 1, height - margin.bottom),
    }),
    [margin, width, height]
  );
  const fonts = useMemo<LiveFonts>(
    () => ({
      axis: matchFont({ fontFamily, fontSize: 11, fontWeight: "500" }),
      tooltip: matchFont({ fontFamily, fontSize: 13, fontWeight: "400" }),
      tooltipStrong: matchFont({ fontFamily, fontSize: 13, fontWeight: "600" }),
      badge: matchFont({ fontFamily, fontSize: 11, fontWeight: "600" }),
      pill: matchFont({ fontFamily, fontSize: 13, fontWeight: "500" }),
    }),
    []
  );

  const windowMs = windowSecs * 1000;
  const tickMs = windowMs / Math.max(1, numXTicks - 1);
  const leadingMs = nowOffsetUnits * tickMs;

  // ── UI-thread state ──────────────────────────────────────────────────
  const range = useMemo(
    () => targetRange(data, value, exaggerate),
    [data, value, exaggerate]
  );
  const times = useSharedValue<number[]>(data.map((d) => d.time * 1000));
  const values = useSharedValue<number[]>(data.map((d) => d.value));
  const targetValue = useSharedValue(value);
  const targetMin = useSharedValue(range.lo);
  const targetMax = useSharedValue(range.hi);
  const nowMs = useSharedValue(Date.now());
  const yMin = useSharedValue(range.lo);
  const yMax = useSharedValue(range.hi);
  const displayValue = useSharedValue(value);
  const speed = useSharedValue(reducedMotion ? 1 : lerpSpeed);
  const isPaused = useSharedValue(paused ? 1 : 0);

  useEffect(() => {
    times.value = data.map((d) => d.time * 1000);
    values.value = data.map((d) => d.value);
  }, [data, times, values]);
  useEffect(() => {
    targetValue.value = value;
    targetMin.value = range.lo;
    targetMax.value = range.hi;
  }, [value, range, targetValue, targetMin, targetMax]);
  useEffect(() => {
    speed.value = reducedMotion ? 1 : lerpSpeed;
    isPaused.value = paused ? 1 : 0;
  }, [reducedMotion, lerpSpeed, paused, speed, isPaused]);

  // Scrub state.
  const scrubbing = useSharedValue(0);
  const scrubOpacity = useSharedValue(0);
  const scrubTime = useSharedValue(0);
  const snappedTime = useSharedValue(-1);
  const fingerX = useSharedValue(0);
  const plotShared = useSharedValue(plot);
  useEffect(() => {
    plotShared.value = plot;
  }, [plot, plotShared]);

  const [activeTime, setActiveTime] = useState<number | null>(null);
  const onScrubRef = useRef(onScrubChange);
  onScrubRef.current = onScrubChange;
  const dataRef = useRef(data);
  dataRef.current = data;
  const notify = useCallback((timeMs: number) => {
    const t = timeMs < 0 ? null : timeMs;
    setActiveTime(t);
    const point =
      t === null
        ? null
        : (dataRef.current.find((p) => p.time * 1000 === t) ?? null);
    onScrubRef.current?.(point);
  }, []);

  const tooltipSpring = springs.tooltip;
  const instant = reducedMotion;

  // Snap to the real point nearest the finger. Runs on touch and every
  // frame, so a resting finger follows the data as it scrolls past.
  const locate = (jump: boolean) => {
    "worklet";
    const p = plotShared.value;
    const w = p.right - p.left;
    const x = Math.min(p.right, Math.max(p.left, fingerX.value));
    const end = nowMs.value + leadingMs;
    const t = end - windowMs + ((x - p.left) / w) * windowMs;
    const ts = times.value;
    const i = nearestTimeIndex(ts, t);
    const snapped = i < 0 ? -1 : (ts[i] ?? -1);
    if (snapped === snappedTime.value) {
      return;
    }
    snappedTime.value = snapped;
    scrubTime.value =
      jump || instant ? snapped : withSpring(snapped, tooltipSpring);
    scheduleOnRN(notify, snapped);
  };

  useFrameCallback((info) => {
    "worklet";
    const dt = Math.min(100, info.timeSincePreviousFrame ?? FRAME_MS);
    // Frame-rate independent version of web's per-frame lerp.
    const k = 1 - (1 - speed.value) ** (dt / FRAME_MS);
    if (isPaused.value === 0) {
      nowMs.value = Date.now();
    }
    const lo = targetMin.value;
    const hi = targetMax.value;
    // Expand instantly, contract smoothly (web).
    yMin.value = lo < yMin.value ? lo : yMin.value + (lo - yMin.value) * k;
    yMax.value = hi > yMax.value ? hi : yMax.value + (hi - yMax.value) * k;
    displayValue.value += (targetValue.value - displayValue.value) * k;
    if (scrubbing.value === 1) {
      locate(false);
    }
  }, true);

  const fade = (to: number) => {
    "worklet";
    scrubOpacity.value = withTiming(to, {
      duration: instant ? 0 : PANEL_FADE_MS * 1.5,
    });
  };

  const scrub = usePanGesture({
    maxPointers: 1,
    activeOffsetX: [-6, 6],
    failOffsetY: [-12, 12],
    onBegin: (e) => {
      "worklet";
      fingerX.value = e.x;
      snappedTime.value = -1;
      scrubbing.value = 1;
      locate(true);
      fade(1);
    },
    onUpdate: (e) => {
      "worklet";
      fingerX.value = e.x;
    },
    onFinalize: () => {
      "worklet";
      scrubbing.value = 0;
      snappedTime.value = -1;
      fade(0);
      scheduleOnRN(notify, -1);
    },
  });

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    setWidth(Math.round(e.nativeEvent.layout.width));
  }, []);

  const activePoint = useMemo(
    () =>
      activeTime === null
        ? null
        : (data.find((p) => p.time * 1000 === activeTime) ?? null),
    [activeTime, data]
  );

  const ctx: LiveChartContextValue = {
    width,
    height,
    margin,
    plot,
    theme,
    fonts,
    springs,
    reducedMotion,
    data,
    value,
    windowMs,
    leadingMs,
    tickMs,
    numXTicks,
    times,
    values,
    nowMs,
    yMin,
    yMax,
    displayValue,
    scrubbing,
    scrubOpacity,
    scrubTime,
    activePoint,
  };

  return (
    <View
      onLayout={onLayout}
      style={[
        heightProp === undefined
          ? { width: "100%", aspectRatio }
          : { width: "100%", height: heightProp },
        style,
      ]}
    >
      {width > 0 && height > 0 ? (
        <GestureDetector gesture={scrub}>
          <Canvas style={{ width, height }}>
            {/* Context doesn't cross the Skia reconciler, so re-provide it. */}
            <LiveChartContext.Provider value={ctx}>
              {children}
            </LiveChartContext.Provider>
          </Canvas>
        </GestureDetector>
      ) : null}
    </View>
  );
}
