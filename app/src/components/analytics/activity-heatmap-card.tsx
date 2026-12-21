import { selectionAsync } from "expo-haptics";
import { memo, useCallback, useMemo } from "react";
import { StyleSheet, Text, View } from "react-native";
import {
  HeatmapCells,
  HeatmapChart,
  HeatmapLegend,
  HeatmapTooltip,
  HeatmapYAxis,
} from "@/components/charts";
import { BklitCard } from "@/components/ui";
import type { HeatmapRow } from "@/lib/api/types";
import { formatCompactNumber } from "@/lib/formatters";
import {
  buildHeatmapGrid,
  createHeatmapLevelMapper,
  WEEKDAYS_MON,
} from "@/lib/stats";
import { useAppTheme } from "@/lib/theme/provider";

interface ActivityHeatmapCardProps {
  rows: HeatmapRow[];
}

const HOUR_TICKS = ["00:00", "06:00", "12:00", "18:00", "23:00"] as const;

export const ActivityHeatmapCard = memo(function ActivityHeatmapCard({
  rows,
}: ActivityHeatmapCardProps) {
  const { colors, chartTheme } = useAppTheme();

  const { columns, maxCount } = useMemo(() => buildHeatmapGrid(rows), [rows]);
  const levelFor = useMemo(
    () => createHeatmapLevelMapper(maxCount),
    [maxCount]
  );

  const onActiveIndexChange = useCallback((index: number | null) => {
    if (index !== null) {
      selectionAsync().catch(() => {});
    }
  }, []);

  return (
    <BklitCard
      note="Hourly traffic by weekday · Touch cells to inspect"
      title="Activity Heatmap"
      variant="chart"
    >
      <HeatmapChart
        color={chartTheme.linePrimary}
        data={columns}
        gap={2}
        levelFor={levelFor}
        margin={{ top: 8, left: 32, right: 8 }}
        onActiveIndexChange={onActiveIndexChange}
        theme={chartTheme}
      >
        <HeatmapYAxis labels={[...WEEKDAYS_MON]} tickFilter="all" />
        <HeatmapCells cornerRadius={3} />
        <HeatmapLegend lessLabel="Quiet" moreLabel="Peak" />
        <HeatmapTooltip
          formatDate={(d) =>
            d.toLocaleDateString("en-US", { weekday: "long" })
          }
          formatLabel={(count) =>
            count === 1 ? "1 visit" : `${formatCompactNumber(count)} visits`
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
