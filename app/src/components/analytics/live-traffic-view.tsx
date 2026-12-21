import * as Haptics from "expo-haptics";
import { Pause, Play, Radio, WifiOff } from "lucide-react-native";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  LiveGrid,
  LiveLine,
  LiveLineChart,
  LiveTooltip,
  LiveXAxis,
  LiveYAxis,
  NumberFlowView,
} from "@/components/charts";
import {
  BklitCard,
  EmptyState,
  Hairline,
  MONO_FONT,
  SkeletonBox,
} from "@/components/ui";
import {
  useLiveAnalytics,
  type LiveWindowPreset,
} from "@/lib/analytics/use-live-analytics";
import type { LogEvent, StatsFilters } from "@/lib/api/types";
import {
  countryFlag,
  formatCompactNumber,
  formatDimensionName,
  formatRelativeTime,
} from "@/lib/formatters";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";

const WINDOW_OPTIONS: readonly LiveWindowPreset[] = ["15m", "30m", "1h"];

const formatMinuteClock = (ms: number) =>
  new Date(ms).toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  });

const formatIntTick = (v: number) =>
  formatCompactNumber(Math.max(0, Math.round(v)));

interface LiveTrafficViewProps {
  enabled: boolean;
  filters: StatsFilters;
  onOpenLink: (slug: string) => void;
}

export function LiveTrafficView({
  enabled,
  filters,
  onOpenLink,
}: LiveTrafficViewProps) {
  const { colors, chartTheme } = useAppTheme();
  const layout = useAdaptiveLayout();
  const live = useLiveAnalytics({ enabled, filters });

  if (live.state.phase === "error") {
    return (
      <EmptyState
        actionLabel="Retry"
        description={live.state.message}
        icon={<WifiOff color={colors.muted} size={22} strokeWidth={1.8} />}
        onAction={live.refresh}
        title="Live feed unavailable"
      />
    );
  }

  const events = live.state.phase === "ready" ? live.state.events : null;

  const pulseCard = (
    <BklitCard
      note={`Visits per minute over the last ${live.windowPreset} · Drag to inspect`}
      title="Live Pulse"
      variant="chart"
    >
      <View style={styles.kpiRow}>
        <View style={styles.kpiItem}>
          <Text style={[styles.kpiLabel, { color: colors.muted }]}>
            Window Visits
          </Text>
          <NumberFlowView
            color={colors.fg}
            fontSize={22}
            fontWeight="700"
            format={formatCompactNumber}
            value={live.series.totalVisits}
          />
        </View>
        <View style={styles.kpiItem}>
          <Text style={[styles.kpiLabel, { color: colors.muted }]}>
            Visitors
          </Text>
          <NumberFlowView
            color={colors.fg}
            fontSize={22}
            fontWeight="700"
            format={formatCompactNumber}
            value={live.windowVisitors}
          />
        </View>
        <View style={styles.kpiItem}>
          <Text style={[styles.kpiLabel, { color: colors.muted }]}>
            Current / min
          </Text>
          <NumberFlowView
            color={chartTheme.linePrimary}
            fontSize={22}
            fontWeight="700"
            format={formatCompactNumber}
            value={live.series.latestValue}
          />
        </View>
      </View>

      {live.state.phase === "loading" ? (
        <View style={styles.chartSkeleton}>
          <SkeletonBox height={196} radius={12} width="100%" />
        </View>
      ) : (
        <LiveLineChart
          data={live.series.points}
          height={196}
          margin={{ top: 18, right: 16, bottom: 32, left: 36 }}
          nowOffsetUnits={0.25}
          numXTicks={4}
          paused={live.paused || !enabled || !live.appActive}
          theme={chartTheme}
          value={live.series.latestValue}
          window={live.windowSeconds}
        >
          <LiveGrid allowDecimals={false} />
          <LiveYAxis allowDecimals={false} formatValue={formatIntTick} />
          <LiveLine
            formatValue={(v) => `${Math.max(0, Math.round(v))}/m`}
            pulse={!live.paused && enabled}
          />
          <LiveXAxis formatTime={formatMinuteClock} />
          <LiveTooltip
            formatTime={formatMinuteClock}
            formatValue={(v) => `${Math.max(0, Math.round(v))} visits`}
            label="Visits"
          />
        </LiveLineChart>
      )}
    </BklitCard>
  );

  const eventsCard =
    live.state.phase === "loading" ? (
      <BklitCard padded>
        <View style={styles.eventSkeletons}>
          {[0, 1, 2, 3].map((i) => (
            <View key={i} style={styles.eventSkeletonRow}>
              <SkeletonBox height={28} radius={8} width={28} />
              <View style={styles.flex1}>
                <SkeletonBox height={13} radius={5} width="45%" />
                <SkeletonBox
                  height={11}
                  radius={4}
                  style={{ marginTop: 6 }}
                  width="70%"
                />
              </View>
              <SkeletonBox height={12} radius={4} width={40} />
            </View>
          ))}
        </View>
      </BklitCard>
    ) : events !== null ? (
      <BklitCard
        note="Most recent visits · Tap a row to inspect link"
        title="Recent Activity"
      >
        {events.length === 0 ? (
          <View style={styles.emptyEvents}>
            <Radio color={colors.subtle} size={20} strokeWidth={1.8} />
            <Text style={[styles.emptyEventsText, { color: colors.muted }]}>
              Waiting for visits in the last {live.windowPreset}...
            </Text>
          </View>
        ) : (
          <View style={styles.eventsList}>
            {events.slice(0, 25).map((ev, idx) => (
              <View key={ev.id}>
                <LiveEventRow event={ev} onPress={onOpenLink} />
                {idx < Math.min(events.length, 25) - 1 ? (
                  <Hairline insetLeft={54} />
                ) : null}
              </View>
            ))}
          </View>
        )}
      </BklitCard>
    ) : null;

  return (
    <View style={styles.wrap}>
      <View style={styles.controlBar}>
        <View style={styles.statusGroup}>
          <View
            style={[
              styles.liveDot,
              {
                backgroundColor: live.paused ? colors.subtle : colors.positive,
              },
            ]}
          />
          <Text style={[styles.statusLabel, { color: colors.fg }]}>
            {live.paused ? "Paused" : "Live · 10s"}
          </Text>
        </View>

        <View style={styles.controlRight}>
          <View
            style={[
              styles.windowTrack,
              { backgroundColor: colors.segmentTrack },
            ]}
          >
            {WINDOW_OPTIONS.map((opt) => {
              const active = opt === live.windowPreset;
              return (
                <Pressable
                  key={opt}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    live.setWindowPreset(opt);
                  }}
                  style={[
                    styles.windowPill,
                    active && {
                      backgroundColor: colors.segmentThumb,
                      borderColor: colors.border,
                      borderWidth: StyleSheet.hairlineWidth,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.windowText,
                      { color: active ? colors.fg : colors.muted },
                    ]}
                  >
                    {opt}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Pressable
            accessibilityLabel={live.paused ? "Resume live updates" : "Pause live updates"}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              live.togglePaused();
            }}
            style={({ pressed }) => [
              styles.pauseBtn,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
                opacity: pressed ? 0.72 : 1,
              },
            ]}
          >
            {live.paused ? (
              <Play color={colors.fg} size={14} strokeWidth={2.2} />
            ) : (
              <Pause color={colors.fg} size={14} strokeWidth={2.2} />
            )}
          </Pressable>
        </View>
      </View>

      {layout.isRegularWidth && eventsCard !== null ? (
        <View style={[styles.twoColRow, { gap: layout.foldGap }]}>
          <View style={styles.flex1}>{pulseCard}</View>
          <View style={styles.flex1}>{eventsCard}</View>
        </View>
      ) : (
        <>
          {pulseCard}
          {eventsCard}
        </>
      )}
    </View>
  );
}

function LiveEventRow({
  event,
  onPress,
}: {
  event: LogEvent;
  onPress: (slug: string) => void;
}) {
  const { colors } = useAppTheme();
  const location = [
    event.city,
    event.country ? formatDimensionName(event.country, "country") : "",
  ]
    .filter(Boolean)
    .join(", ");
  const client = [event.browser, event.os].filter(Boolean).join(" · ");
  const refLabel = event.referer
    ? formatDimensionName(event.referer, "referer")
    : "Direct";
  const detailLine = [location || "Unknown", refLabel, client]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      disabled={!event.slug}
      onPress={() => {
        if (event.slug) onPress(event.slug);
      }}
      style={({ pressed }) => [
        styles.eventRow,
        {
          backgroundColor: pressed ? colors.surfacePressed : "transparent",
        },
      ]}
    >
      <Text style={styles.flag}>
        {event.country ? countryFlag(event.country) : "🌐"}
      </Text>

      <View style={styles.eventBody}>
        <Text
          ellipsizeMode="middle"
          numberOfLines={1}
          style={[styles.eventSlug, { color: colors.fg }]}
        >
          {event.slug ? `/${event.slug}` : "/"}
        </Text>
        <Text
          numberOfLines={1}
          style={[styles.eventMeta, { color: colors.muted }]}
        >
          {detailLine}
        </Text>
      </View>

      <Text style={[styles.eventTime, { color: colors.subtle }]}>
        {event.timestamp > 0 ? formatRelativeTime(event.timestamp) : "now"}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: BKLIT_SPACING.cardGap },
  twoColRow: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  flex1: { flex: 1 },
  controlBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 10,
  },
  statusGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  statusLabel: {
    fontSize: 13,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  controlRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  windowTrack: {
    flexDirection: "row",
    padding: 3,
    borderRadius: 10,
    gap: 2,
  },
  windowPill: {
    minWidth: 38,
    minHeight: 30,
    paddingHorizontal: 8,
    borderRadius: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  windowText: {
    fontSize: 12,
    fontWeight: "600",
  },
  pauseBtn: {
    width: 36,
    height: 36,
    borderRadius: BKLIT_RADIUS.chip,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: "center",
    justifyContent: "center",
  },
  kpiRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 6,
    gap: 12,
  },
  kpiItem: { flex: 1, gap: 2 },
  kpiLabel: { fontSize: 11, fontWeight: "500" },
  chartSkeleton: {
    height: 196,
    paddingHorizontal: 8,
    justifyContent: "center",
  },
  eventSkeletons: { gap: 14 },
  eventSkeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
  },
  emptyEvents: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 32,
    gap: 8,
  },
  emptyEventsText: {
    fontSize: 13,
  },
  eventsList: { paddingBottom: 4 },
  eventRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 11,
    minHeight: 54,
  },
  flag: {
    fontSize: 18,
    width: 26,
    textAlign: "center",
  },
  eventBody: {
    flex: 1,
    gap: 2,
  },
  eventSlug: {
    fontFamily: MONO_FONT,
    fontSize: 13,
    fontWeight: "600",
  },
  eventMeta: {
    fontSize: 12,
  },
  eventTime: {
    fontSize: 11,
    fontVariant: ["tabular-nums"],
  },
});
