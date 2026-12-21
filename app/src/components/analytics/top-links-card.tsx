import * as Haptics from "expo-haptics";
import { ArrowUpRight, ChevronDown, ChevronUp } from "lucide-react-native";
import { memo, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { BklitCard, Hairline, MONO_FONT } from "@/components/ui";
import type { MetricRow } from "@/lib/api/types";
import { formatCompactNumber } from "@/lib/formatters";
import { useI18n } from "@/lib/i18n/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_SPACING } from "@/lib/theme/tokens";

interface TopLinksCardProps {
  rows: MetricRow[];
  onFilterSlug: (slug: string) => void;
  onOpenLinkDetail: (slug: string) => void;
}

export const TopLinksCard = memo(function TopLinksCard({
  rows,
  onFilterSlug,
  onOpenLinkDetail,
}: TopLinksCardProps) {
  const { colors, chartTheme } = useAppTheme();
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);

  const visibleRows = useMemo(
    () => (expanded ? rows.slice(0, 10) : rows.slice(0, 5)),
    [expanded, rows]
  );

  if (rows.length === 0) return null;

  const totalCount = rows.reduce((sum, r) => sum + r.count, 0);
  const maxCount = rows[0]?.count ?? 1;

  return (
    <BklitCard
      note={t("analytics.top_links.note")}
      title={t("analytics.top_links.title")}
    >
      <View style={styles.body}>
        {visibleRows.map((row, idx) => {
          const cleanSlug = row.name.replace(/^\/+/, "");
          const pct =
            totalCount > 0 ? Math.round((row.count / totalCount) * 100) : 0;
          const barRatio =
            maxCount > 0 ? Math.max(0.04, row.count / maxCount) : 0;

          return (
            <View key={`${cleanSlug}-${idx}`}>
              <View style={styles.rowWrap}>
                <Pressable
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    onFilterSlug(cleanSlug);
                  }}
                  style={({ pressed }) => [
                    styles.rowMain,
                    {
                      backgroundColor: pressed
                        ? colors.surfacePressed
                        : "transparent",
                    },
                  ]}
                >
                  <View style={styles.rowTop}>
                    <Text
                      ellipsizeMode="middle"
                      numberOfLines={1}
                      style={[styles.slug, { color: colors.fg }]}
                    >
                      /{cleanSlug}
                    </Text>
                    <View style={styles.countGroup}>
                      <Text style={[styles.pct, { color: colors.subtle }]}>
                        {pct}%
                      </Text>
                      <Text style={[styles.count, { color: colors.fg }]}>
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
                          backgroundColor: chartTheme.linePrimary,
                        },
                      ]}
                    />
                  </View>
                </Pressable>

                <Pressable
                  accessibilityLabel={t("analytics.top_links.open_a11y", {
                    slug: cleanSlug,
                  })}
                  hitSlop={6}
                  onPress={() => onOpenLinkDetail(cleanSlug)}
                  style={({ pressed }) => [
                    styles.openBtn,
                    {
                      backgroundColor: pressed
                        ? colors.surfaceMuted
                        : "transparent",
                    },
                  ]}
                >
                  <ArrowUpRight
                    color={colors.muted}
                    size={16}
                    strokeWidth={2}
                  />
                </Pressable>
              </View>

              {idx < visibleRows.length - 1 ? <Hairline /> : null}
            </View>
          );
        })}

        {rows.length > 5 ? (
          <>
            <Hairline insetLeft={0} />
            <Pressable
              onPress={() => {
                Haptics.selectionAsync().catch(() => {});
                setExpanded((v) => !v);
              }}
              style={({ pressed }) => [
                styles.expandBtn,
                {
                  backgroundColor: pressed
                    ? colors.surfacePressed
                    : "transparent",
                },
              ]}
            >
              <Text style={[styles.expandLabel, { color: colors.muted }]}>
                {expanded
                  ? t("analytics.top_links.show_top5")
                  : t("analytics.top_links.show_top_n", {
                      count: Math.min(rows.length, 10),
                    })}
              </Text>
              {expanded ? (
                <ChevronUp color={colors.muted} size={14} strokeWidth={2.2} />
              ) : (
                <ChevronDown color={colors.muted} size={14} strokeWidth={2.2} />
              )}
            </Pressable>
          </>
        ) : null}
      </View>
    </BklitCard>
  );
});

const styles = StyleSheet.create({
  body: { paddingBottom: 2 },
  rowWrap: {
    flexDirection: "row",
    alignItems: "center",
    paddingRight: 8,
  },
  rowMain: {
    flex: 1,
    paddingLeft: BKLIT_SPACING.cardPad,
    paddingRight: 8,
    paddingVertical: 11,
    gap: 7,
  },
  rowTop: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  slug: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: "600",
    flexShrink: 1,
  },
  countGroup: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 8,
  },
  pct: {
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
  count: {
    fontSize: 14,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
    minWidth: 34,
    textAlign: "right",
  },
  barTrack: {
    height: 4,
    borderRadius: 2,
    overflow: "hidden",
  },
  barFill: {
    height: "100%",
    borderRadius: 2,
  },
  openBtn: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  expandBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    minHeight: 40,
  },
  expandLabel: {
    fontSize: 12,
    fontWeight: "600",
  },
});
