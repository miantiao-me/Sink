import { useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  Bar,
  BarChart,
  BarXAxis,
  ChartTooltip,
  Grid,
  Ring,
  RingCenter,
  RingChart,
  RingGrid,
  RingLabels,
} from "@/components/charts";
import { useChartHaptics } from "@/components/ui";
import type { MetricRow, StatsDimension } from "@/lib/api/types";
import { formatCompactNumber } from "@/lib/formatters";
import { toBarMetricData, toRingMetricData } from "@/lib/stats";
import { useAppTheme } from "@/lib/theme/provider";

interface DimensionChartsProps {
  mode: "bar" | "ring";
  dimension: StatsDimension;
  rows: MetricRow[];
}

export function DimensionCharts({
  mode,
  dimension,
  rows,
}: DimensionChartsProps) {
  const { colors, chartTheme } = useAppTheme();
  const haptics = useChartHaptics();

  const barData = useMemo(
    () => toBarMetricData(rows, dimension),
    [dimension, rows]
  );
  const ringData = useMemo(
    () => toRingMetricData(rows, dimension, chartTheme.series),
    [chartTheme.series, dimension, rows]
  );

  if (mode === "bar") {
    return (
      <BarChart
        barGap={0.28}
        data={barData}
        height={200}
        margin={{ top: 24 }}
        onActiveIndexChange={haptics.onActiveIndexChange}
        theme={chartTheme}
        xDataKey="name"
      >
        <Grid horizontal />
        <Bar
          dataKey="count"
          fill={chartTheme.linePrimary}
          label="Visits"
          lineCap={6}
        />
        <BarXAxis />
        <ChartTooltip formatValue={formatCompactNumber} />
      </BarChart>
    );
  }

  return (
    <View style={styles.ringWrap}>
      <RingChart
        baseInnerRadius={44}
        data={ringData}
        onActiveIndexChange={haptics.onActiveIndexChange}
        ringGap={5}
        strokeWidth={11}
        style={styles.ringChart}
        theme={chartTheme}
        trackColor={colors.surfaceMuted}
      >
        <RingGrid />
        {ringData.map((item, index) => (
          <Ring index={index} key={`${item.label}-${index}`} />
        ))}
        <RingLabels colorByRing />
        <RingCenter defaultLabel="Top Visits" />
      </RingChart>

      <View style={styles.ringLegend}>
        {ringData.map((item, idx) => (
          <View key={`${item.label}-${idx}`} style={styles.ringLegendItem}>
            <View
              style={[
                styles.ringDot,
                { backgroundColor: item.color ?? chartTheme.linePrimary },
              ]}
            />
            <Text
              numberOfLines={1}
              style={[styles.ringLegendLabel, { color: colors.fg }]}
            >
              {item.label}
            </Text>
            <Text style={[styles.ringLegendVal, { color: colors.muted }]}>
              {formatCompactNumber(item.value)}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  ringWrap: {
    alignItems: "center",
    gap: 12,
    paddingTop: 4,
  },
  ringChart: {
    width: "100%",
    maxWidth: 270,
  },
  ringLegend: {
    width: "100%",
    paddingHorizontal: 8,
    gap: 6,
  },
  ringLegendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ringDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  ringLegendLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: "500",
  },
  ringLegendVal: {
    fontSize: 13,
    fontVariant: ["tabular-nums"],
    fontWeight: "600",
  },
});
