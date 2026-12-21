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
import { getActiveIntlLocale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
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
  const { locale, t } = useI18n();
  const haptics = useChartHaptics();

  const data = useMemo(
    () => buildChartPoints(views, range, unit),
    [range, unit, views]
  );

  const formatTooltipDate = useMemo(
    () => (date: Date) =>
      unit === "hour"
        ? date.toLocaleString(getActiveIntlLocale(), {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: false,
          })
        : date.toLocaleDateString(getActiveIntlLocale(), {
            month: "short",
            day: "numeric",
            year: "numeric",
          }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, unit]
  );

  return (
    <BklitCard
      note={t("analytics.trend.note")}
      right={
        <View style={styles.legend}>
          <LegendChip
            color={chartTheme.linePrimary}
            label={t("analytics.visits")}
          />
          <LegendChip
            color={chartTheme.lineSecondary}
            label={t("analytics.visitors")}
          />
        </View>
      }
      title={t("analytics.trend.title")}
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
        <Area
          dataKey="visits"
          fillOpacity={0.14}
          label={t("analytics.visits")}
        />
        <Area
          dataKey="visitors"
          fillOpacity={0.08}
          label={t("analytics.visitors")}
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
