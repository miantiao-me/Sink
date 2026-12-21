import { DashPathEffect, Line, vec } from "@shopify/react-native-skia";
import { type SharedValue, useDerivedValue } from "react-native-reanimated";
import { useLiveChart } from "./live-line-chart";
import { type LivePlot, liveY } from "./live-math";
import { type LiveTickOptions, useLiveYTicks } from "./live-y-axis";

export interface LiveGridProps extends LiveTickOptions {
  stroke?: string;
  /** Default: [4, 4]. `null` for solid. */
  strokeDasharray?: [number, number] | null;
}

/** Horizontal rows on the same ticks as `<LiveYAxis>`, following the domain. */
export function LiveGrid({
  stroke,
  strokeDasharray = [4, 4],
  ...tickOptions
}: LiveGridProps) {
  const { plot, theme, yMin, yMax } = useLiveChart();
  const ticks = useLiveYTicks(tickOptions);
  return (
    <>
      {ticks.map((v) => (
        <Row
          color={stroke ?? theme.grid}
          dash={strokeDasharray}
          key={v}
          plot={plot}
          value={v}
          yMax={yMax}
          yMin={yMin}
        />
      ))}
    </>
  );
}

function Row({
  value,
  plot,
  color,
  dash,
  yMin,
  yMax,
}: {
  value: number;
  plot: LivePlot;
  color: string;
  dash: [number, number] | null;
  yMin: SharedValue<number>;
  yMax: SharedValue<number>;
}) {
  const p1 = useDerivedValue(() =>
    vec(plot.left, Math.round(liveY(value, yMin.value, yMax.value, plot)) + 0.5)
  );
  const p2 = useDerivedValue(() =>
    vec(
      plot.right,
      Math.round(liveY(value, yMin.value, yMax.value, plot)) + 0.5
    )
  );
  // Rows leave quietly past the plot edges.
  const opacity = useDerivedValue(() => {
    const y = liveY(value, yMin.value, yMax.value, plot);
    return y < plot.top - 0.5 || y > plot.bottom + 0.5 ? 0 : 1;
  });
  return (
    <Line color={color} opacity={opacity} p1={p1} p2={p2} strokeWidth={1}>
      {dash ? <DashPathEffect intervals={dash} /> : null}
    </Line>
  );
}
