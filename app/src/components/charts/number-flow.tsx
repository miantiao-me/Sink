import {
  Canvas,
  type Color,
  Group,
  matchFont,
  rect,
  type SkFont,
  Text,
} from "@shopify/react-native-skia";
import { useEffect, useMemo, useState } from "react";
import {
  Platform,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import {
  Easing,
  type EasingFunction,
  isSharedValue,
  type SharedValue,
  useAnimatedReaction,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";

/**
 * Native NumberFlow: each digit is a column that spins to its new value in
 * the direction the number moved, digits and separators slide as the width
 * changes, and places entering or leaving fade. Everything runs on the UI
 * thread, so a value driven by a SharedValue (e.g. scrubbing) never
 * re-renders React.
 */

export type NumberFlowAlign = "left" | "center" | "right";

export interface NumberFlowTiming {
  duration: number;
  /** Omit for NumberFlow's default spring feel. */
  easing?: EasingFunction;
}

export interface NumberFlowProps {
  /** A number (formatted on the JS thread) or a SharedValue (UI thread). */
  value: number | SharedValue<number>;
  /**
   * Formatter. With a number `value` it runs on the JS thread; with a
   * SharedValue it runs on the UI thread and must be a worklet. Default:
   * en-US grouping, integers.
   */
  format?: (value: number) => string;
  /** Pre-formatted text on the UI thread (wins over `format`), e.g. strings precomputed per touched index. `value` still sets the spin direction. */
  text?: SharedValue<string>;
  prefix?: string;
  suffix?: string;
  font: SkFont;
  color?: Color;
  /** Anchor x; the number is laid out from it per `align`. */
  x?: number;
  /** Text baseline. */
  y: number;
  align?: NumberFlowAlign;
  /** Integer places to allocate. Default: 7. */
  maxIntegerDigits?: number;
  /** Fraction places to allocate. Default: 2. */
  maxFractionDigits?: number;
  /** Default: true (off under Reduce Motion). */
  animated?: boolean;
  /** Spin + layout timing. Default: NumberFlow's 900ms spring. */
  transformTiming?: NumberFlowTiming;
  /** Enter / exit fade. Default: 450ms ease-out (NumberFlow). */
  opacityDuration?: number;
}

/** NumberFlow's default transform spring (900ms, a hint of overshoot). */
const FLOW_SPRING = { duration: 900, dampingRatio: 0.85 };
const FLOW_OPACITY_MS = 450;
const FLOW_FADE_EASING = Easing.out(Easing.quad);

type SlotKind = 0 | 1 | 2 | 3; // digit, separator, decimal, fraction

interface FlowState {
  ready: boolean;
  fromX: number[];
  toX: number[];
  fromVis: number[];
  toVis: number[];
  fromPos: number[];
  toPos: number[];
  chars: string[];
  fromPreX: number;
  toPreX: number;
  fromPostX: number;
  toPostX: number;
  pre: string;
  post: string;
  num: number;
  text: string;
  anchor: number;
}

const EMPTY_STATE: FlowState = {
  ready: false,
  fromX: [],
  toX: [],
  fromVis: [],
  toVis: [],
  fromPos: [],
  toPos: [],
  chars: [],
  fromPreX: 0,
  toPreX: 0,
  fromPostX: 0,
  toPostX: 0,
  pre: "",
  post: "",
  num: 0,
  text: "",
  anchor: 0,
};

/** en-US grouping, up to `maxFrac` fraction digits (trailing zeros trimmed). */
export function formatFlowNumber(value: number, maxFrac = 0): string {
  "worklet";
  const neg = value < 0;
  let fixed = Math.abs(value).toFixed(maxFrac);
  if (maxFrac > 0) {
    while (fixed.endsWith("0")) {
      fixed = fixed.slice(0, -1);
    }
    if (fixed.endsWith(".")) {
      fixed = fixed.slice(0, -1);
    }
  }
  const dot = fixed.indexOf(".");
  const int = dot < 0 ? fixed : fixed.slice(0, dot);
  const frac = dot < 0 ? "" : fixed.slice(dot);
  let grouped = "";
  for (let i = 0; i < int.length; i++) {
    const fromRight = int.length - i;
    grouped += int[i];
    if (fromRight > 1 && (fromRight - 1) % 3 === 0) {
      grouped += ",";
    }
  }
  return `${neg && Number(fixed) !== 0 ? "-" : ""}${grouped}${frac}`;
}

interface FlowLayout {
  xs: number[];
  vis: number[];
  digits: number[];
  chars: string[];
  preX: number;
  postX: number;
  pre: string;
  post: string;
  width: number;
}

interface ParsedFlow {
  pre: string;
  post: string;
  /** Integer digits by place, 0 = ones. */
  intDigits: number[];
  /** Separator between place k and k - 1, at index k. */
  seps: string[];
  hasDot: boolean;
  fracDigits: number[];
}

function digitsOf(body: string, reverse: boolean, seps?: string[]): number[] {
  "worklet";
  const out: number[] = [];
  const n = body.length;
  for (let j = 0; j < n; j++) {
    const c = body[reverse ? n - 1 - j : j] as string;
    if (c >= "0" && c <= "9") {
      out.push(c.charCodeAt(0) - 48);
    } else if (seps) {
      seps[out.length] = c;
    }
  }
  return out;
}

/** Prefix / integer / fraction / suffix of an en-US formatted string. */
function parseFlow(s: string): ParsedFlow {
  "worklet";
  let first = -1;
  let last = -1;
  for (let i = 0; i < s.length; i++) {
    const c = s[i] as string;
    if (c >= "0" && c <= "9") {
      first = first < 0 ? i : first;
      last = i;
    }
  }
  if (first < 0) {
    return {
      pre: s,
      post: "",
      intDigits: [],
      seps: [],
      hasDot: false,
      fracDigits: [],
    };
  }
  const body = s.slice(first, last + 1);
  const dotAt = body.lastIndexOf(".");
  const seps: string[] = [];
  const intDigits = digitsOf(
    dotAt < 0 ? body : body.slice(0, dotAt),
    true,
    seps
  );
  const fracDigits = dotAt < 0 ? [] : digitsOf(body.slice(dotAt + 1), false);
  return {
    pre: s.slice(0, first),
    post: s.slice(last + 1),
    intDigits,
    seps,
    hasDot: dotAt >= 0,
    fracDigits,
  };
}

/** One slot's digit (or -1), symbol, visibility and advance width. */
function slotContent(
  kind: number,
  place: number,
  p: ParsedFlow,
  font: SkFont,
  digitW: number
): { digit: number; char: string; shown: boolean; w: number } {
  "worklet";
  if (kind === 0) {
    const shown = place < p.intDigits.length;
    return {
      digit: shown ? (p.intDigits[place] ?? 0) : -1,
      char: "",
      shown,
      w: digitW,
    };
  }
  if (kind === 3) {
    const shown = place <= p.fracDigits.length;
    return {
      digit: shown ? (p.fracDigits[place - 1] ?? 0) : -1,
      char: "",
      shown,
      w: digitW,
    };
  }
  const sep = p.seps[place];
  const char = kind === 2 ? "." : (sep ?? ",");
  const shown =
    kind === 2
      ? p.hasDot && p.fracDigits.length > 0
      : sep !== undefined && place < p.intDigits.length;
  return { digit: -1, char, shown, w: font.getTextWidth(char) };
}

/**
 * Lay a formatted string out over fixed slots: integer places right to
 * left from the decimal point, separators between them, then fraction
 * places. Text before the first digit / after the last is prefix / suffix.
 * Hidden slots collapse where they would sit, so they grow from there.
 */
function layoutFlow(
  s: string,
  kinds: number[],
  places: number[],
  font: SkFont,
  digitW: number,
  anchor: number,
  alignFactor: number
): FlowLayout {
  "worklet";
  const p = parseFlow(s);
  const n = kinds.length;
  const xs: number[] = new Array(n);
  const vis: number[] = new Array(n);
  const digits: number[] = new Array(n);
  const chars: string[] = new Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) {
    const c = slotContent(kinds[i] ?? 0, places[i] ?? 0, p, font, digitW);
    xs[i] = acc;
    vis[i] = c.shown ? 1 : 0;
    digits[i] = c.digit;
    chars[i] = c.char;
    acc += c.shown ? c.w : 0;
  }
  const preW = p.pre ? font.getTextWidth(p.pre) : 0;
  const postW = p.post ? font.getTextWidth(p.post) : 0;
  const width = preW + acc + postW;
  const left = anchor - width * alignFactor;
  for (let i = 0; i < n; i++) {
    xs[i] = left + preW + (xs[i] ?? 0);
  }
  return {
    xs,
    vis,
    digits,
    chars,
    preX: left,
    postX: left + preW + acc,
    pre: p.pre,
    post: p.post,
    width,
  };
}

/** Shift every x by `dx` (the anchor moved, e.g. the canvas resized). */
function shiftState(prev: FlowState, anchor: number): FlowState {
  "worklet";
  const dx = anchor - prev.anchor;
  return {
    ...prev,
    fromX: prev.fromX.map((v) => v + dx),
    toX: prev.toX.map((v) => v + dx),
    fromPreX: prev.fromPreX + dx,
    toPreX: prev.toPreX + dx,
    fromPostX: prev.fromPostX + dx,
    toPostX: prev.toPostX + dx,
    anchor,
  };
}

/** Jump straight to a layout (first paint, or animation off). */
function snapState(
  prev: FlowState,
  L: FlowLayout,
  text: string,
  num: number,
  anchor: number
): FlowState {
  "worklet";
  const pos = L.digits.map((d, i) => (d >= 0 ? d : (prev.toPos[i] ?? 0)));
  return {
    ready: true,
    fromX: L.xs,
    toX: L.xs,
    fromVis: L.vis,
    toVis: L.vis,
    fromPos: pos,
    toPos: pos,
    chars: L.chars,
    fromPreX: L.preX,
    toPreX: L.preX,
    fromPostX: L.postX,
    toPostX: L.postX,
    pre: L.pre,
    post: L.post,
    num,
    text,
    anchor,
  };
}

/** Column position to spin to: the way the number moved, wrapping at 9 / 0. */
function spinTarget(cur: number, digit: number, trend: number): number {
  "worklet";
  const base = Math.round(cur);
  const curDigit = ((base % 10) + 10) % 10;
  const up = (digit - curDigit + 10) % 10;
  const down = (curDigit - digit + 10) % 10;
  if (trend > 0) {
    return base + up;
  }
  if (trend < 0) {
    return base - down;
  }
  return base + (up <= down ? up : -down);
}

/** Start a new animation from wherever the previous one is now (t, f). */
function rollState(
  prev: FlowState,
  L: FlowLayout,
  text: string,
  num: number,
  anchor: number,
  t: number,
  f: number
): FlowState {
  "worklet";
  const count = L.xs.length;
  const trend = Math.sign(num - prev.num);
  const fromX: number[] = new Array(count);
  const fromVis: number[] = new Array(count);
  const fromPos: number[] = new Array(count);
  const toPos: number[] = new Array(count);
  for (let i = 0; i < count; i++) {
    const x0 = prev.fromX[i] ?? 0;
    fromX[i] = x0 + ((prev.toX[i] ?? 0) - x0) * t;
    const v0 = prev.fromVis[i] ?? 0;
    const vis = v0 + ((prev.toVis[i] ?? 0) - v0) * f;
    fromVis[i] = vis;
    const p0 = prev.fromPos[i] ?? 0;
    const cur = p0 + ((prev.toPos[i] ?? 0) - p0) * t;
    const d = L.digits[i] ?? -1;
    // Entering places appear on their digit and fade in.
    const entering = d >= 0 && vis < 0.5;
    fromPos[i] = entering ? d : cur;
    if (d < 0) {
      toPos[i] = cur;
    } else {
      toPos[i] = entering ? d : spinTarget(cur, d, trend);
    }
  }
  return {
    ready: true,
    fromX,
    toX: L.xs,
    fromVis,
    toVis: L.vis,
    fromPos,
    toPos,
    chars: L.chars,
    fromPreX: prev.fromPreX + (prev.toPreX - prev.fromPreX) * t,
    toPreX: L.preX,
    fromPostX: prev.fromPostX + (prev.toPostX - prev.fromPostX) * t,
    toPostX: L.postX,
    pre: L.pre,
    post: L.post,
    num,
    text,
    anchor,
  };
}

const ALIGN_FACTOR: Record<NumberFlowAlign, number> = {
  left: 0,
  center: 0.5,
  right: 1,
};

function slotPlan(maxInt: number, maxFrac: number) {
  const kinds: SlotKind[] = [];
  const places: number[] = [];
  for (let k = maxInt - 1; k >= 0; k--) {
    kinds.push(0);
    places.push(k);
    if (k > 0) {
      kinds.push(1);
      places.push(k);
    }
  }
  if (maxFrac > 0) {
    kinds.push(2);
    places.push(0);
    for (let j = 1; j <= maxFrac; j++) {
      kinds.push(3);
      places.push(j);
    }
  }
  return { kinds, places };
}

function digitMetrics(font: SkFont) {
  const widths = Array.from({ length: 10 }, (_, d) =>
    font.getTextWidth(String(d))
  );
  const metrics = font.getMetrics();
  return {
    widths,
    digitW: Math.max(...widths),
    ascent: metrics.ascent,
    lineH: metrics.descent - metrics.ascent,
  };
}

const defaultFormat = (value: number) => {
  "worklet";
  return formatFlowNumber(value, 0);
};

export function NumberFlow({
  value,
  format,
  text,
  prefix = "",
  suffix = "",
  font,
  color = "#000000",
  x = 0,
  y,
  align = "left",
  maxIntegerDigits = 7,
  maxFractionDigits = 2,
  animated = true,
  transformTiming,
  opacityDuration = FLOW_OPACITY_MS,
}: NumberFlowProps) {
  const reducedMotion = useReducedMotion();
  const live = animated && !reducedMotion;
  const shared = isSharedValue(value);

  const { kinds, places } = useMemo(
    () => slotPlan(maxIntegerDigits, maxFractionDigits),
    [maxIntegerDigits, maxFractionDigits]
  );
  const metrics = useMemo(() => digitMetrics(font), [font]);

  // Plain numbers format on the JS thread and push into shared values.
  const jsText = shared
    ? ""
    : `${prefix}${(format ?? defaultFormat)(value as number)}${suffix}`;
  const ownText = useSharedValue(jsText);
  const ownNum = useSharedValue(shared ? 0 : (value as number));
  useEffect(() => {
    if (!shared) {
      ownText.value = jsText;
      ownNum.value = value as number;
    }
  }, [shared, jsText, value, ownText, ownNum]);

  // Only a SharedValue `value` runs `format` on the UI thread.
  const uiFormat = shared ? (format ?? defaultFormat) : defaultFormat;
  const source = useDerivedValue(() => {
    if (text) {
      return text.value;
    }
    if (shared) {
      return `${prefix}${uiFormat((value as SharedValue<number>).value)}${suffix}`;
    }
    return ownText.value;
  });
  const num = useDerivedValue(() =>
    shared ? (value as SharedValue<number>).value : ownNum.value
  );

  const state = useSharedValue<FlowState>(EMPTY_STATE);
  const clock = useSharedValue(1);
  const fade = useSharedValue(1);
  const alignFactor = ALIGN_FACTOR[align];
  const { digitW } = metrics;
  const timingDuration = transformTiming?.duration;
  const timingEasing = transformTiming?.easing;

  useAnimatedReaction(
    () => ({ s: source.value, n: num.value }),
    (next) => {
      let prev = state.value;
      if (prev.ready && prev.anchor !== x) {
        prev = shiftState(prev, x);
        state.value = prev;
      }
      if (prev.ready && prev.text === next.s && prev.num === next.n) {
        return;
      }
      const L = layoutFlow(next.s, kinds, places, font, digitW, x, alignFactor);
      if (!(prev.ready && live)) {
        state.value = snapState(prev, L, next.s, next.n, x);
        clock.value = 1;
        fade.value = 1;
        return;
      }
      const t = clock.value;
      const f = Math.min(1, Math.max(0, fade.value));
      state.value = rollState(prev, L, next.s, next.n, x, t, f);
      clock.value = 0;
      clock.value =
        timingDuration === undefined
          ? withSpring(1, FLOW_SPRING)
          : withTiming(1, {
              duration: timingDuration,
              easing: timingEasing ?? FLOW_FADE_EASING,
            });
      fade.value = 0;
      fade.value = withTiming(1, {
        duration: opacityDuration,
        easing: FLOW_FADE_EASING,
      });
    },
    [kinds, places, font, digitW, x, alignFactor, live]
  );

  const preX = useDerivedValue(() => {
    const s = state.value;
    return s.fromPreX + (s.toPreX - s.fromPreX) * clock.value;
  });
  const postX = useDerivedValue(() => {
    const s = state.value;
    return s.fromPostX + (s.toPostX - s.fromPostX) * clock.value;
  });
  const preText = useDerivedValue(() => state.value.pre);
  const postText = useDerivedValue(() => state.value.post);

  // Digits spin inside one band: one line above / below is clipped.
  const clip = useMemo(
    () => rect(-10_000, y + metrics.ascent, 20_000, metrics.lineH),
    [y, metrics]
  );

  return (
    <Group clip={clip}>
      <Text color={color} font={font} text={preText} x={preX} y={y} />
      {kinds.map((kind, i) =>
        kind === 0 || kind === 3 ? (
          <DigitSlot
            clock={clock}
            color={color}
            digitW={digitW}
            fade={fade}
            font={font}
            index={i}
            // Fixed slot plan: index keys are stable.
            key={i}
            lineH={metrics.lineH}
            state={state}
            widths={metrics.widths}
            y={y}
          />
        ) : (
          <SymbolSlot
            clock={clock}
            color={color}
            fade={fade}
            font={font}
            index={i}
            key={i}
            state={state}
            y={y}
          />
        )
      )}
      <Text color={color} font={font} text={postText} x={postX} y={y} />
    </Group>
  );
}

interface SlotProps {
  index: number;
  state: SharedValue<FlowState>;
  clock: SharedValue<number>;
  fade: SharedValue<number>;
  font: SkFont;
  color: Color;
  y: number;
}

function SymbolSlot({ index, state, clock, fade, font, color, y }: SlotProps) {
  const x = useDerivedValue(() => {
    const s = state.value;
    const from = s.fromX[index] ?? 0;
    return from + ((s.toX[index] ?? 0) - from) * clock.value;
  });
  const opacity = useDerivedValue(() => {
    const s = state.value;
    const from = s.fromVis[index] ?? 0;
    const v = from + ((s.toVis[index] ?? 0) - from) * fade.value;
    return Math.min(1, Math.max(0, v));
  });
  const char = useDerivedValue(() => state.value.chars[index] ?? "");
  return (
    <Text color={color} font={font} opacity={opacity} text={char} x={x} y={y} />
  );
}

function DigitSlot({
  index,
  state,
  clock,
  fade,
  font,
  color,
  y,
  digitW,
  widths,
  lineH,
}: SlotProps & { digitW: number; widths: number[]; lineH: number }) {
  const transform = useDerivedValue(() => {
    const s = state.value;
    const from = s.fromX[index] ?? 0;
    return [{ translateX: from + ((s.toX[index] ?? 0) - from) * clock.value }];
  });
  const opacity = useDerivedValue(() => {
    const s = state.value;
    const from = s.fromVis[index] ?? 0;
    const v = from + ((s.toVis[index] ?? 0) - from) * fade.value;
    return Math.min(1, Math.max(0, v));
  });
  const pos = useDerivedValue(() => {
    const s = state.value;
    const from = s.fromPos[index] ?? 0;
    return from + ((s.toPos[index] ?? 0) - from) * clock.value;
  });

  // Two glyphs: the digit at floor(pos) and the next one below it. Rising
  // values move the column up; each glyph fades with its distance.
  const textA = useDerivedValue(
    () => `${((Math.floor(pos.value) % 10) + 10) % 10}`
  );
  const textB = useDerivedValue(
    () => `${((Math.floor(pos.value + 1) % 10) + 10) % 10}`
  );
  const xA = useDerivedValue(() => {
    const d = ((Math.floor(pos.value) % 10) + 10) % 10;
    return (digitW - (widths[d] ?? digitW)) / 2;
  });
  const xB = useDerivedValue(() => {
    const d = ((Math.floor(pos.value + 1) % 10) + 10) % 10;
    return (digitW - (widths[d] ?? digitW)) / 2;
  });
  const yA = useDerivedValue(
    () => y + (Math.floor(pos.value) - pos.value) * lineH
  );
  const yB = useDerivedValue(
    () => y + (Math.floor(pos.value) + 1 - pos.value) * lineH
  );
  const opacityA = useDerivedValue(
    () => 1 - (pos.value - Math.floor(pos.value))
  );
  const opacityB = useDerivedValue(() => pos.value - Math.floor(pos.value));

  return (
    <Group opacity={opacity} transform={transform}>
      <Text
        color={color}
        font={font}
        opacity={opacityA}
        text={textA}
        x={xA}
        y={yA}
      />
      <Text
        color={color}
        font={font}
        opacity={opacityB}
        text={textB}
        x={xB}
        y={yB}
      />
    </Group>
  );
}

const fontFamily = Platform.select({
  ios: "Helvetica Neue",
  default: "sans-serif",
});

export interface NumberFlowViewProps
  extends Omit<NumberFlowProps, "font" | "x" | "y" | "value" | "text"> {
  /** A plain number (the view sizes itself to the formatted width). */
  value: number;
  fontSize?: number;
  fontWeight?: "400" | "500" | "600" | "700" | "800";
  style?: StyleProp<ViewStyle>;
}

/**
 * `NumberFlow` in its own small canvas, for React Native layouts (e.g. a
 * label under a gauge). Sized to the number; keeps the wider of the old and
 * new width while it animates so nothing clips.
 */
export function NumberFlowView({
  value,
  format,
  prefix = "",
  suffix = "",
  fontSize = 24,
  fontWeight = "700",
  align = "left",
  maxIntegerDigits = 7,
  maxFractionDigits = 2,
  style,
  ...rest
}: NumberFlowViewProps) {
  const font = useMemo(
    () => matchFont({ fontFamily, fontSize, fontWeight }),
    [fontSize, fontWeight]
  );
  const metrics = useMemo(() => digitMetrics(font), [font]);
  const { kinds, places } = useMemo(
    () => slotPlan(maxIntegerDigits, maxFractionDigits),
    [maxIntegerDigits, maxFractionDigits]
  );
  const text = `${prefix}${(format ?? defaultFormat)(value)}${suffix}`;
  const target = useMemo(
    () =>
      Math.ceil(
        layoutFlow(text, kinds, places, font, metrics.digitW, 0, 0).width
      ),
    [text, kinds, places, font, metrics.digitW]
  );
  const [width, setWidth] = useState(target);
  useEffect(() => {
    setWidth((w) => Math.max(w, target));
    const id = setTimeout(() => setWidth(target), 1000);
    return () => clearTimeout(id);
  }, [target]);

  const height = Math.ceil(metrics.lineH) + 2;
  const anchor = width * ALIGN_FACTOR[align];
  return (
    <View style={[{ width, height }, style]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <NumberFlow
          {...rest}
          align={align}
          font={font}
          format={format}
          maxFractionDigits={maxFractionDigits}
          maxIntegerDigits={maxIntegerDigits}
          prefix={prefix}
          suffix={suffix}
          value={value}
          x={anchor}
          y={1 - metrics.ascent}
        />
      </Canvas>
    </View>
  );
}
