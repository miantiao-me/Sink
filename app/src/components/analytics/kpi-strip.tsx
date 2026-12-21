import { TrendingDown, TrendingUp } from "lucide-react-native";
import { memo } from "react";
import { StyleSheet, Text, View } from "react-native";
import { NumberFlowView } from "@/components/charts";
import { BklitCard } from "@/components/ui";
import type { LinkCounters } from "@/lib/api/types";
import { formatCompactNumber } from "@/lib/formatters";
import { computePercentDelta } from "@/lib/stats";
import { useI18n } from "@/lib/i18n/provider";
import { useAppTheme } from "@/lib/theme/provider";

interface KpiStripProps {
  counters: LinkCounters;
  previousCounters?: LinkCounters | null;
}

export const KpiStrip = memo(function KpiStrip({
  counters,
  previousCounters,
}: KpiStripProps) {
  const { colors, chartTheme } = useAppTheme();
  const { t } = useI18n();

  const items = [
    {
      key: "visits",
      label: t("analytics.visits"),
      value: counters.visits,
      prev: previousCounters?.visits,
      dot: chartTheme.linePrimary,
    },
    {
      key: "visitors",
      label: t("analytics.visitors"),
      value: counters.visitors,
      prev: previousCounters?.visitors,
      dot: chartTheme.lineSecondary,
    },
    {
      key: "referers",
      label: t("analytics.referers"),
      value: counters.referers,
      prev: previousCounters?.referers,
      dot: chartTheme.chart3,
    },
  ] as const;

  return (
    <View style={styles.row}>
      {items.map((item) => {
        const delta =
          item.prev !== undefined
            ? computePercentDelta(item.value, item.prev)
            : null;
        const isUp = delta !== null && delta > 0;
        const isDown = delta !== null && delta < 0;
        const deltaColor = isUp
          ? colors.positive
          : isDown
            ? colors.negative
            : colors.muted;

        return (
          <BklitCard key={item.key} style={styles.card}>
            <View style={styles.labelRow}>
              <View style={[styles.dot, { backgroundColor: item.dot }]} />
              <Text
                maxFontSizeMultiplier={1.35}
                numberOfLines={1}
                style={[styles.label, { color: colors.muted }]}
              >
                {item.label}
              </Text>
            </View>

            <NumberFlowView
              color={colors.fg}
              fontSize={22}
              fontWeight="700"
              format={formatCompactNumber}
              value={item.value}
            />

            {/* Reserve fixed height so toggling presets with/without deltas never shifts charts below */}
            <View style={styles.deltaRow}>
              {delta !== null ? (
                <>
                  {isUp ? (
                    <TrendingUp
                      color={deltaColor}
                      size={11}
                      strokeWidth={2.3}
                    />
                  ) : isDown ? (
                    <TrendingDown
                      color={deltaColor}
                      size={11}
                      strokeWidth={2.3}
                    />
                  ) : null}
                  <Text
                    maxFontSizeMultiplier={1.35}
                    style={[styles.deltaText, { color: deltaColor }]}
                  >
                    {isUp ? `+${delta}%` : `${delta}%`}
                  </Text>
                </>
              ) : (
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[styles.deltaText, { color: colors.subtle }]}
                >
                  —
                </Text>
              )}
            </View>
          </BklitCard>
        );
      })}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: 10,
  },
  card: {
    flex: 1,
    minHeight: 88,
    paddingHorizontal: 13,
    paddingVertical: 13,
    gap: 5,
    justifyContent: "space-between",
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  label: {
    fontSize: 12,
    fontWeight: "500",
    letterSpacing: -0.1,
  },
  deltaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 3,
    height: 15,
  },
  deltaText: {
    fontSize: 11,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
});
