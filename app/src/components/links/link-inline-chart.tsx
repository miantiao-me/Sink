import * as Haptics from "expo-haptics";
import { ArrowUpRight, RotateCw } from "lucide-react-native";
import { memo, useCallback, useEffect, useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  Area,
  AreaChart,
  Background,
  ChartTooltip,
  NumberFlowView,
  XAxis,
} from "@/components/charts";
import { BklitCard, SkeletonBox, useChartHaptics } from "@/components/ui";
import { isSyntheticSearchId } from "@/lib/api/parsers";
import {
  APIError,
  isAbortError,
  type LinkCounters,
  type StatsBucket,
  type ViewDataPoint,
} from "@/lib/api/types";
import { buildChartPoints, formatCompactNumber } from "@/lib/formatters";
import { getActiveIntlLocale } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { useSession } from "@/lib/session/provider";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS } from "@/lib/theme/tokens";

type InlineWindow = "24h" | "7d" | "30d";

const INLINE_WINDOWS: readonly { value: InlineWindow; label: string }[] = [
  { value: "24h", label: "24H" },
  { value: "7d", label: "7D" },
  { value: "30d", label: "30D" },
];

type InlineChartState =
  | { status: "loading" }
  | { status: "error"; message: string }
  | {
      status: "ready";
      swapping: boolean;
      counters: LinkCounters;
      views: ViewDataPoint[];
    };

interface LinkInlineChartProps {
  linkId?: string;
  slug: string;
  lifetimeVisits?: number;
  refreshKey?: number;
  onOpenFullAnalytics: () => void;
}

const INLINE_CHART_HEIGHT = 184;
const ZERO_COUNTERS: LinkCounters = { visits: 0, visitors: 0, referers: 0 };

function computeInlineRange(window: InlineWindow): {
  start: number;
  end: number;
  unit: StatsBucket;
} {
  const nowSec = Math.floor(Date.now() / 1000);
  if (window === "24h") {
    return { start: nowSec - 86_400, end: nowSec, unit: "hour" };
  }
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - (window === "7d" ? 6 : 29));
  return {
    start: Math.floor(start.getTime() / 1000),
    end: nowSec,
    unit: "day",
  };
}

/**
 * Surfaces the link's live pulse inline with 24H / 7D / 30D switching
 * and lifetime totals. Keeps the Skia canvas mounted across window changes
 * so switching ranges never flashes or shifts layout.
 */
export const LinkInlineChart = memo(function LinkInlineChart({
  linkId,
  slug,
  lifetimeVisits,
  refreshKey = 0,
  onOpenFullAnalytics,
}: LinkInlineChartProps) {
  const { api, handleAuthFailure } = useSession();
  const { colors, chartTheme } = useAppTheme();
  const { locale, t } = useI18n();
  const haptics = useChartHaptics();
  const [windowKey, setWindowKey] = useState<InlineWindow>("7d");
  const [state, setState] = useState<InlineChartState>({ status: "loading" });

  const stableId = linkId && !isSyntheticSearchId(linkId) ? linkId : undefined;

  const range = useMemo(
    () => computeInlineRange(windowKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [windowKey, refreshKey]
  );

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!api) return;
      setState((prev) =>
        prev.status === "ready"
          ? { ...prev, swapping: true }
          : { status: "loading" }
      );
      try {
        const [counterRows, viewRows] = await Promise.all([
          api.counters({
            ids: stableId ? [stableId] : undefined,
            startAt: range.start,
            endAt: range.end,
            filters: stableId ? undefined : { slug },
            signal,
          }),
          api.views({
            id: stableId,
            unit: range.unit,
            startAt: range.start,
            endAt: range.end,
            filters: stableId ? undefined : { slug },
            signal,
          }),
        ]);
        if (signal?.aborted) return;
        const first = counterRows[0];
        setState({
          status: "ready",
          swapping: false,
          counters: first
            ? {
                visits: first.visits,
                visitors: first.visitors,
                referers: first.referers,
              }
            : ZERO_COUNTERS,
          views: viewRows,
        });
      } catch (err) {
        if (isAbortError(err)) return;
        if (err instanceof APIError && err.code === "unauthorized") {
          handleAuthFailure();
          return;
        }
        setState({
          status: "error",
          message: t("detail.activity_load_error"),
        });
      }
    },
    [
      api,
      handleAuthFailure,
      range.end,
      range.start,
      range.unit,
      slug,
      stableId,
      t,
    ]
  );

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal);
    return () => controller.abort();
  }, [load]);

  const points = useMemo(
    () =>
      buildChartPoints(
        state.status === "ready" ? state.views : [],
        range,
        range.unit
      ),
    [range, state]
  );

  const formatTooltipDate = useMemo(
    () => (date: Date) =>
      range.unit === "hour"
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
    [locale, range.unit]
  );

  return (
    <BklitCard
      note={t("detail.activity_note")}
      right={
        <Pressable
          accessibilityLabel={t("detail.open_full_analytics")}
          hitSlop={8}
          onPress={onOpenFullAnalytics}
          style={({ pressed }) => [
            styles.fullBtn,
            { backgroundColor: colors.surfaceMuted, opacity: pressed ? 0.7 : 1 },
          ]}
        >
          <Text style={[styles.fullBtnText, { color: colors.fg }]}>
            {t("detail.full_analytics")}
          </Text>
          <ArrowUpRight color={colors.muted} size={13} strokeWidth={2.2} />
        </Pressable>
      }
      title={t("detail.activity_title")}
      variant="chart"
    >
      <View style={styles.controlsRow}>
        <View style={styles.kpiRow}>
          <KpiMetric
            color={chartTheme.linePrimary}
            label={t("analytics.visits")}
            value={state.status === "ready" ? state.counters.visits : 0}
          />
          <KpiMetric
            color={chartTheme.lineSecondary}
            label={t("analytics.visitors")}
            value={state.status === "ready" ? state.counters.visitors : 0}
          />
          {lifetimeVisits !== undefined ? (
            <KpiMetric
              color={colors.muted}
              label={t("detail.all_time")}
              value={lifetimeVisits}
            />
          ) : null}
        </View>

        <View
          style={[
            styles.windowGroup,
            { backgroundColor: colors.segmentTrack },
          ]}
        >
          {INLINE_WINDOWS.map((opt) => {
            const active = opt.value === windowKey;
            return (
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                hitSlop={8}
                key={opt.value}
                onPress={() => {
                  if (active) return;
                  Haptics.selectionAsync().catch(() => {});
                  setWindowKey(opt.value);
                }}
                style={[
                  styles.windowBtn,
                  active && {
                    backgroundColor: colors.segmentThumb,
                    borderColor: colors.border,
                    borderWidth: StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.windowLabel,
                    { color: active ? colors.fg : colors.muted },
                  ]}
                >
                  {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {state.status === "loading" ? (
        <View style={styles.chartSlot}>
          <SkeletonBox
            height={INLINE_CHART_HEIGHT - 20}
            radius={12}
            width="100%"
          />
        </View>
      ) : state.status === "error" ? (
        <Pressable onPress={() => load()} style={styles.errorBox}>
          <RotateCw color={colors.muted} size={16} strokeWidth={2} />
          <Text style={[styles.errorText, { color: colors.muted }]}>
            {t("detail.tap_to_retry", { message: state.message })}
          </Text>
        </Pressable>
      ) : (
        <View
          style={[
            styles.chartReadyWrap,
            state.swapping && styles.swappingDim,
          ]}
        >
          <AreaChart
            data={points}
            height={INLINE_CHART_HEIGHT}
            margin={{ top: 22 }}
            theme={chartTheme}
            {...haptics}
          >
            <Background
              fadeHorizontalLength={24}
              fadeVerticalLength={24}
              pattern="dots"
            />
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
            <XAxis />
            <ChartTooltip
              formatLabel={formatTooltipDate}
              formatValue={formatCompactNumber}
            />
          </AreaChart>
        </View>
      )}
    </BklitCard>
  );
});

function KpiMetric({
  color,
  label,
  value,
}: {
  color: string;
  label: string;
  value: number;
}) {
  const { colors } = useAppTheme();

  return (
    <View style={styles.kpiItem}>
      <View style={styles.legendLabel}>
        <View style={[styles.dot, { backgroundColor: color }]} />
        <Text style={[styles.kpiLabel, { color: colors.muted }]}>{label}</Text>
      </View>
      <View style={styles.kpiValueSlot}>
        <NumberFlowView
          color={colors.fg}
          fontSize={20}
          fontWeight="700"
          format={formatCompactNumber}
          value={value}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fullBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    minHeight: 30,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: BKLIT_RADIUS.pill,
  },
  fullBtnText: {
    fontSize: 12,
    fontWeight: "600",
  },
  controlsRow: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 10,
    paddingHorizontal: 8,
    paddingTop: 6,
    paddingBottom: 4,
  },
  kpiRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 18,
    flexShrink: 1,
  },
  kpiItem: { gap: 2 },
  kpiValueSlot: {
    minHeight: 26,
    justifyContent: "center",
  },
  legendLabel: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: "500",
  },
  windowGroup: {
    flexDirection: "row",
    padding: 2,
    borderRadius: 9,
    gap: 2,
  },
  windowBtn: {
    minWidth: 34,
    minHeight: 28,
    paddingHorizontal: 7,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  windowLabel: {
    fontSize: 11,
    fontWeight: "600",
  },
  chartSlot: {
    height: INLINE_CHART_HEIGHT,
    paddingHorizontal: 8,
    justifyContent: "center",
  },
  chartReadyWrap: {
    height: INLINE_CHART_HEIGHT,
  },
  swappingDim: {
    opacity: 0.6,
  },
  errorBox: {
    height: INLINE_CHART_HEIGHT,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
  },
  errorText: {
    fontSize: 13,
    fontWeight: "500",
  },
});
