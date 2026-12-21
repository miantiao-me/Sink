import {
  Circle,
  DashPathEffect,
  Group,
  Line,
  LinearGradient,
  Rect,
  RoundedRect,
  Shadow,
  Text,
  vec,
} from "@shopify/react-native-skia";
import { useDerivedValue } from "react-native-reanimated";
import { useLiveChart } from "./live-line-chart";
import { liveX, liveY, valueAt } from "./live-math";
import { formatLiveTime } from "./live-x-axis";
import { DOT_HALO_OPACITY, DOT_HALO_SCALE, DOT_SIZE } from "./motion";
import { withAlpha } from "./theme";

export interface LiveTooltipProps {
  /** Row label. Default: "Value". */
  label?: string;
  /** Value text (JS thread). Default: 2 decimals. */
  formatValue?: (value: number) => string;
  /** Header text from a time in ms (JS thread). Default: HH:MM:SS. */
  formatTime?: (timeMs: number) => string;
  /** Crosshair dash, e.g. `[4, 4]`. Omit for the faded gradient line. */
  indicatorDasharray?: [number, number];
  /** Dot / row colour. Default: theme primary. */
  color?: string;
  showCrosshair?: boolean;
  showPanel?: boolean;
}

// ChartTooltip panel metrics.
const PAD_X = 12;
const HEADER_H = 32;
const BODY_PAD_Y = 10;
const ROW_H = 18;
const ROW_DOT = 8;
const LABEL_GAP = 8;
const VALUE_GAP = 24;
const MIN_WIDTH = 140;
const RADIUS = 12;
/** Gap between crosshair and panel (ChartTooltip). */
const TOOLTIP_PANEL_OFFSET = 16;

const defaultFormat = (v: number) => v.toFixed(2);

/**
 * Scrub UI: crosshair and dot on the snapped point (they glide on the
 * tooltip spring and scroll with the data) and a ChartTooltip-style panel.
 */
export function LiveTooltip({
  label = "Value",
  formatValue = defaultFormat,
  formatTime = formatLiveTime,
  indicatorDasharray,
  color,
  showCrosshair = true,
  showPanel = true,
}: LiveTooltipProps) {
  const {
    plot,
    theme,
    fonts,
    windowMs,
    leadingMs,
    times,
    values,
    nowMs,
    yMin,
    yMax,
    scrubOpacity,
    scrubTime,
    activePoint,
  } = useLiveChart();
  const dotColor = color ?? theme.linePrimary;

  const cx = useDerivedValue(() =>
    liveX(scrubTime.value, nowMs.value + leadingMs, windowMs, plot)
  );
  const cy = useDerivedValue(() => {
    const v = valueAt(times.value, values.value, scrubTime.value);
    return Number.isFinite(v) ? liveY(v, yMin.value, yMax.value, plot) : -100;
  });
  const p1 = useDerivedValue(() => vec(cx.value, plot.top));
  const p2 = useDerivedValue(() => vec(cx.value, plot.bottom));
  const barX = useDerivedValue(() => cx.value - 0.5);

  const title = activePoint ? formatTime(activePoint.time * 1000) : "";
  const valueText = activePoint ? formatValue(activePoint.value) : "";
  const titleW = fonts.tooltipStrong.getTextWidth(title);
  const labelW = fonts.tooltip.getTextWidth(label);
  const valueW = fonts.tooltipStrong.getTextWidth(valueText);
  const panelW = Math.ceil(
    Math.max(
      MIN_WIDTH,
      titleW + PAD_X * 2,
      ROW_DOT + LABEL_GAP + labelW + VALUE_GAP + valueW + PAD_X * 2
    )
  );
  const panelH = HEADER_H + BODY_PAD_Y * 2 + ROW_H;
  // Right of the crosshair; flips left near the edge.
  const panelX = useDerivedValue(() => {
    const right = cx.value + TOOLTIP_PANEL_OFFSET;
    return right + panelW > plot.right
      ? cx.value - TOOLTIP_PANEL_OFFSET - panelW
      : right;
  });
  const panelTransform = useDerivedValue(() => [
    { translateX: panelX.value },
    { translateY: plot.top },
  ]);
  const rowY = HEADER_H + BODY_PAD_Y;

  const clear = withAlpha(theme.crosshair, 0);
  const crosshair = indicatorDasharray ? (
    <Line color={theme.crosshair} p1={p1} p2={p2} strokeWidth={1}>
      <DashPathEffect intervals={indicatorDasharray} />
    </Line>
  ) : (
    <Rect height={plot.bottom - plot.top} width={1} x={barX} y={plot.top}>
      <LinearGradient
        colors={[clear, theme.crosshair, theme.crosshair, clear]}
        end={vec(0, plot.bottom)}
        positions={[0, 0.1, 0.9, 1]}
        start={vec(0, plot.top)}
      />
    </Rect>
  );
  return (
    <Group opacity={scrubOpacity}>
      {showCrosshair ? crosshair : null}
      <Circle
        color={withAlpha(dotColor, DOT_HALO_OPACITY)}
        cx={cx}
        cy={cy}
        r={DOT_SIZE * DOT_HALO_SCALE}
      />
      <Circle color={dotColor} cx={cx} cy={cy} r={DOT_SIZE} />
      {showPanel && activePoint ? (
        <Group transform={panelTransform}>
          <RoundedRect
            color={theme.tooltipBackground}
            height={panelH}
            r={RADIUS}
            width={panelW}
            x={0}
            y={0}
          >
            <Shadow blur={12} color="rgba(0,0,0,0.10)" dx={0} dy={4} />
          </RoundedRect>
          <RoundedRect
            color={theme.tooltipBorder}
            height={panelH - 1}
            r={RADIUS - 0.5}
            strokeWidth={1}
            style="stroke"
            width={panelW - 1}
            x={0.5}
            y={0.5}
          />
          <Text
            color={theme.tooltipForeground}
            font={fonts.tooltipStrong}
            text={title}
            x={PAD_X}
            y={HEADER_H / 2 + 4.5}
          />
          <Rect
            color={theme.tooltipBorder}
            height={1}
            width={panelW}
            x={0}
            y={HEADER_H}
          />
          <Circle
            color={dotColor}
            cx={PAD_X + ROW_DOT / 2}
            cy={rowY + ROW_H / 2}
            r={ROW_DOT / 2}
          />
          <Text
            color={theme.tooltipMuted}
            font={fonts.tooltip}
            text={label}
            x={PAD_X + ROW_DOT + LABEL_GAP}
            y={rowY + ROW_H / 2 + 4.5}
          />
          <Text
            color={theme.tooltipForeground}
            font={fonts.tooltipStrong}
            text={valueText}
            x={panelW - PAD_X - valueW}
            y={rowY + ROW_H / 2 + 4.5}
          />
        </Group>
      ) : null}
    </Group>
  );
}
