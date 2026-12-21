import { selectionAsync } from "expo-haptics";
import { memo, useCallback, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  HeatmapCells,
  HeatmapChart,
  HeatmapLegend,
  HeatmapTooltip,
  HeatmapYAxis,
} from "@/components/charts";
import { BklitCard } from "@/components/ui";
import type { HeatmapRow } from "@/lib/api/types";
import { formatCompactNumber, formatVisitCount } from "@/lib/formatters";
import { getActiveIntlLocale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import {
  buildHeatmapGrid,
  createHeatmapLevelMapper,
  getWeekdaysMon,
} from "@/lib/stats";
import { useAppTheme } from "@/lib/theme/provider";

type HeatmapMetric = "visits" | "visitors";

interface ActivityHeatmapCardProps {
  rows: HeatmapRow[];
}

const HOUR_TICKS = ["00:00", "06:00", "12:00", "18:00", "23:00"] as const;

export const ActivityHeatmapCard = memo(function ActivityHeatmapCard({
  rows,
}: ActivityHeatmapCardProps) {
  const { colors, chartTheme } = useAppTheme();
  const { locale, t } = useI18n();
  const [metric, setMetric] = useState<HeatmapMetric>("visits");
  const weekdayLabels = useMemo(
    () => getWeekdaysMon(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale]
  );

  const { columns, maxCount } = useMemo(
    () => buildHeatmapGrid(rows, metric),
    [rows, metric]
  );
  const levelFor = useMemo(
    () => createHeatmapLevelMapper(maxCount),
    [maxCount]
  );

  const onActiveIndexChange = useCallback((index: number | null) => {
    if (index !== null) {
      selectionAsync().catch(() => {});
    }
  }, []);

  const metricColor =
    metric === "visitors" ? chartTheme.lineSecondary : chartTheme.linePrimary;

  return (
    <BklitCard
      note={t("analytics.heatmap.note")}
      right={
        <View
          style={[
            styles.metricGroup,
            { backgroundColor: colors.segmentTrack },
          ]}
        >
          {(["visits", "visitors"] as const).map((opt) => {
            const active = metric === opt;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                hitSlop={8}
                key={opt}
                onPress={() => {
                  if (active) return;
                  selectionAsync().catch(() => {});
                  setMetric(opt);
                }}
                style={[
                  styles.metricBtn,
                  active && {
                    backgroundColor: colors.segmentThumb,
                    borderColor: colors.border,
                    borderWidth: StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <Text
                  maxFontSizeMultiplier={1.25}
                  style={[
                    styles.metricBtnText,
                    { color: active ? colors.fg : colors.muted },
                  ]}
                >
                  {opt === "visits"
                    ? t("analytics.visits")
                    : t("analytics.visitors")}
                </Text>
              </Pressable>
            );
          })}
        </View>
      }
      title={t("analytics.heatmap.title")}
      variant="chart"
    >
      <HeatmapChart
        color={metricColor}
        data={columns}
        gap={2}
        levelFor={levelFor}
        margin={{ top: 8, left: 32, right: 8 }}
        onActiveIndexChange={onActiveIndexChange}
        theme={chartTheme}
      >
        <HeatmapYAxis labels={weekdayLabels} tickFilter="all" />
        <HeatmapCells cornerRadius={3} />
        <HeatmapLegend
          lessLabel={t("analytics.heatmap.quiet")}
          moreLabel={t("analytics.heatmap.peak")}
        />
        <HeatmapTooltip
          formatDate={(d) =>
            d.toLocaleDateString(getActiveIntlLocale(), { weekday: "long" })
          }
          formatLabel={(count) =>
            metric === "visitors"
              ? t("analytics.heatmap.tooltip_visitors", {
                  count: formatCompactNumber(count),
                })
              : formatVisitCount(count)
          }
          formatSubtitle={(d) => `${String(d.getHours()).padStart(2, "0")}:00`}
        />
      </HeatmapChart>

      <View style={styles.hourTicks}>
        {HOUR_TICKS.map((label) => (
          <Text key={label} style={[styles.hourLabel, { color: colors.subtle }]}>
            {label}
          </Text>
        ))}
      </View>
    </BklitCard>
  );
});

const styles = StyleSheet.create({
  metricGroup: {
    flexDirection: "row",
    padding: 2,
    borderRadius: 9,
    gap: 2,
  },
  metricBtn: {
    minHeight: 28,
    paddingHorizontal: 9,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  metricBtnText: {
    fontSize: 11,
    fontWeight: "600",
  },
  hourTicks: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingLeft: 32,
    paddingRight: 8,
    marginTop: -2,
  },
  hourLabel: {
    fontSize: 10,
    fontWeight: "500",
    fontVariant: ["tabular-nums"],
  },
});
