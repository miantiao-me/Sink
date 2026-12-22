import { memo, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  Area,
  AreaChart,
  Background,
  ChartTooltip,
  SegmentBackground,
  SegmentChangeBadge,
  SegmentLineFrom,
  SegmentLineTo,
  XAxis,
} from "@/components/charts";
import { BklitCard, useChartHaptics } from "@/components/ui";
import type { StatsBucket, ViewDataPoint } from "@/lib/api/types";
import { buildChartPoints, formatCompactNumber } from "@/lib/formatters";
import { useAppTheme } from "@/lib/theme/provider";

interface VisitTrendCardProps {
  views: ViewDataPoint[];
  range: { start: number; end: number };
  unit: StatsBucket;
}

export const VisitTrendCard = memo(function VisitTrendCard({
  views,
  range,
  unit,
}: VisitTrendCardProps) {
  const { chartTheme } = useAppTheme();
  const haptics = useChartHaptics();

  const data = useMemo(
    () => buildChartPoints(views, range, unit),
    [range, unit, views]
  );

  const formatTooltipDate = useMemo(
    () => (date: Date) =>
      unit === "hour"
        ? date.toLocaleString("en-US", {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })
        : date.toLocaleDateString("en-US", {
            month: "short",
            day: "numeric",
            year: "numeric",
          }),
    [unit]
  );

  return (
    <BklitCard
      note="Scrub · 2-finger range"
      right={
        <View style={styles.legend}>
          <LegendChip color={chartTheme.linePrimary} label="Visits" />
          <LegendChip color={chartTheme.lineSecondary} label="Visitors" />
        </View>
      }
      title="Visit Trend"
      variant="chart"
    >
      <AreaChart
        data={data}
        height={200}
        margin={{ top: 28 }}
        theme={chartTheme}
        {...haptics}
      >
        <Background
          fadeHorizontalLength={28}
          fadeVerticalLength={28}
          pattern="dots"
        />
        <SegmentBackground trendKey="visits" />
        <Area dataKey="visits" fillOpacity={0.14} label="Visits" />
        <Area
          dataKey="visitors"
          fillOpacity={0.08}
          label="Visitors"
          strokeWidth={1.5}
        />
        <SegmentLineFrom trendKey="visits" />
        <SegmentLineTo trendKey="visits" />
        <XAxis />
        <ChartTooltip
          formatLabel={formatTooltipDate}
          formatValue={formatCompactNumber}
        />
        <SegmentChangeBadge valueKey="visits" />
      </AreaChart>
    </BklitCard>
  );
});

function LegendChip({ color, label }: { color: string; label: string }) {
  const { colors } = useAppTheme();
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={[styles.legendText, { color: colors.muted }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  legend: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  legendItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  swatch: {
    width: 8,
    height: 3,
    borderRadius: 2,
  },
  legendText: {
    fontSize: 11,
    fontWeight: "500",
  },
});
