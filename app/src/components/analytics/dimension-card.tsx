import * as Haptics from "expo-haptics";
import { BarChart2, CircleDot, List, RotateCw } from "lucide-react-native";
import { memo, type ReactNode, useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BklitCard, FilterPill, Hairline, SkeletonBox } from "@/components/ui";
import { canFilterDimensionValue } from "@/lib/analytics/use-analytics";
import type { MetricRow, StatsDimension } from "@/lib/api/types";
import {
  countryFlag,
  formatCompactNumber,
  formatDimensionName,
} from "@/lib/formatters";
import type { AppMessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { ALL_DIMENSIONS, getDimensionLabel } from "@/lib/stats";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_SPACING } from "@/lib/theme/tokens";
import { DimensionCharts } from "./dimension-charts";

type ViewMode = "list" | "bar" | "ring";

const MODE_NOTE_KEYS: Record<ViewMode, AppMessageKey> = {
  list: "analytics.dimension.note_list",
  bar: "analytics.dimension.note_bar",
  ring: "analytics.dimension.note_ring",
};

interface DimensionCardProps {
  dimension: StatsDimension;
  onDimensionChange: (dim: StatsDimension) => void;
  rows: MetricRow[];
  totalVisits?: number;
  loading: boolean;
  error?: string | null;
  onRetry?: () => void;
  activeFilterValue?: string;
  onToggleFilter: (dimension: StatsDimension, rawName: string) => void;
}

export const DimensionCard = memo(function DimensionCard({
  dimension,
  onDimensionChange,
  rows,
  totalVisits,
  loading,
  error,
  onRetry,
  activeFilterValue,
  onToggleFilter,
}: DimensionCardProps) {
  const { colors, chartTheme } = useAppTheme();
  const { t } = useI18n();
  const [mode, setMode] = useState<ViewMode>("list");

  const rowsSum = useMemo(
    () => rows.reduce((sum, r) => sum + r.count, 0),
    [rows]
  );
  const totalCount =
    totalVisits !== undefined && totalVisits > rowsSum ? totalVisits : rowsSum;
  const maxRowCount = rows[0]?.count ?? 1;
  const title = getDimensionLabel(dimension) || t("analytics.dimension.fallback");

  return (
    <View style={styles.section}>
      <ScrollView
        contentContainerStyle={styles.dimStrip}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        {ALL_DIMENSIONS.map((dim) => (
          <FilterPill
            active={dim === dimension}
            key={dim}
            label={getDimensionLabel(dim)}
            onPress={() => onDimensionChange(dim)}
          />
        ))}
      </ScrollView>

      <BklitCard
        note={t(MODE_NOTE_KEYS[mode])}
        right={
          <View
            style={[styles.modeGroup, { backgroundColor: colors.segmentTrack }]}
          >
            <ModeButton
              active={mode === "list"}
              icon={
                <List
                  color={mode === "list" ? colors.fg : colors.muted}
                  size={15}
                  strokeWidth={2.2}
                />
              }
              label={t("analytics.dimension.view_list")}
              onPress={() => setMode("list")}
            />
            <ModeButton
              active={mode === "bar"}
              icon={
                <BarChart2
                  color={mode === "bar" ? colors.fg : colors.muted}
                  size={15}
                  strokeWidth={2.2}
                />
              }
              label={t("analytics.dimension.view_bar")}
              onPress={() => setMode("bar")}
            />
            <ModeButton
              active={mode === "ring"}
              icon={
                <CircleDot
                  color={mode === "ring" ? colors.fg : colors.muted}
                  size={15}
                  strokeWidth={2.2}
                />
              }
              label={t("analytics.dimension.view_ring")}
              onPress={() => setMode("ring")}
            />
          </View>
        }
        title={title}
        variant={mode === "list" ? "default" : "chart"}
      >
        {loading && rows.length === 0 ? (
          <View style={styles.skeletonList}>
            {[0, 1, 2, 3].map((i) => (
              <View key={i} style={styles.skeletonRow}>
                <View style={styles.skeletonTop}>
                  <SkeletonBox
                    height={13}
                    radius={5}
                    width={`${48 - i * 6}%`}
                  />
                  <SkeletonBox height={13} radius={5} width={44} />
                </View>
                <SkeletonBox height={4} radius={2} width={`${82 - i * 16}%`} />
              </View>
            ))}
          </View>
        ) : error && rows.length === 0 ? (
          <Pressable onPress={onRetry} style={styles.errorState}>
            <RotateCw color={colors.muted} size={15} strokeWidth={2} />
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              {t("detail.tap_to_retry", { message: error })}
            </Text>
          </Pressable>
        ) : rows.length === 0 ? (
          <View style={styles.center}>
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              {t("analytics.dimension.no_data")}
            </Text>
          </View>
        ) : mode === "list" ? (
          <View style={styles.listBody}>
            {rows.slice(0, 10).map((row, idx) => {
              const canFilter = canFilterDimensionValue(dimension, row.name);
              const isSelected = canFilter && activeFilterValue === row.name;
              const pct =
                totalCount > 0 ? Math.round((row.count / totalCount) * 100) : 0;
              const barRatio =
                maxRowCount > 0 ? Math.max(0.03, row.count / maxRowCount) : 0;

              return (
                <View key={`${dimension}-${idx}-${row.name}`}>
                  <Pressable
                    disabled={!canFilter}
                    onPress={() => {
                      if (!canFilter) return;
                      Haptics.selectionAsync().catch(() => {});
                      onToggleFilter(dimension, row.name);
                    }}
                    style={({ pressed }) => [
                      styles.metricRow,
                      {
                        backgroundColor: isSelected
                          ? colors.surfaceMuted
                          : canFilter && pressed
                            ? colors.surfacePressed
                            : "transparent",
                      },
                    ]}
                  >
                    <View style={styles.metricTop}>
                      <View style={styles.metricNameWrap}>
                        {dimension === "country" ? (
                          <Text style={styles.flag}>
                            {countryFlag(row.name)}
                          </Text>
                        ) : null}
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.metricName,
                            {
                              color: colors.fg,
                              fontWeight: isSelected ? "700" : "500",
                            },
                          ]}
                        >
                          {formatDimensionName(row.name, dimension)}
                        </Text>
                      </View>
                      <View style={styles.metricRight}>
                        <Text
                          style={[styles.metricPct, { color: colors.subtle }]}
                        >
                          {pct}%
                        </Text>
                        <Text
                          style={[styles.metricCount, { color: colors.fg }]}
                        >
                          {formatCompactNumber(row.count)}
                        </Text>
                      </View>
                    </View>

                    <View
                      style={[
                        styles.barTrack,
                        { backgroundColor: colors.surfaceMuted },
                      ]}
                    >
                      <View
                        style={[
                          styles.barFill,
                          {
                            width: `${Math.round(barRatio * 100)}%`,
                            backgroundColor: isSelected
                              ? chartTheme.lineSecondary
                              : chartTheme.linePrimary,
                          },
                        ]}
                      />
                    </View>
                  </Pressable>
                  {idx < Math.min(rows.length, 10) - 1 ? <Hairline /> : null}
                </View>
              );
            })}
          </View>
        ) : (
          <DimensionCharts
            activeFilterValue={activeFilterValue}
            dimension={dimension}
            mode={mode}
            onToggleFilter={onToggleFilter}
            rows={rows}
          />
        )}
      </BklitCard>
    </View>
  );
});

function ModeButton({
  active,
  icon,
  label,
  onPress,
}: {
  active: boolean;
  icon: ReactNode;
  label: string;
  onPress: () => void;
}) {
  const { colors } = useAppTheme();
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      hitSlop={8}
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress();
      }}
      style={[
        styles.modeBtn,
        active && {
          backgroundColor: colors.segmentThumb,
          borderColor: colors.border,
          borderWidth: StyleSheet.hairlineWidth,
        },
      ]}
    >
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  dimStrip: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 2,
  },
  modeGroup: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 10,
    gap: 2,
  },
  modeBtn: {
    width: 34,
    height: 30,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  skeletonList: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingBottom: 14,
    paddingTop: 6,
    gap: 16,
  },
  skeletonRow: { gap: 8 },
  skeletonTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  center: {
    paddingVertical: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  errorState: {
    paddingVertical: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  emptyText: { fontSize: 13 },
  listBody: { paddingBottom: 6 },
  metricRow: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 11,
    gap: 7,
  },
  metricTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  metricNameWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  flag: { fontSize: 15 },
  metricName: { fontSize: 14, flexShrink: 1 },
  metricRight: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
  },
  metricPct: { fontSize: 11, fontVariant: ["tabular-nums"] },
  metricCount: {
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    minWidth: 36,
    textAlign: "right",
  },
  barTrack: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  barFill: { height: "100%", borderRadius: 2 },
});
