import * as Haptics from "expo-haptics";
import { router, Stack, useIsFocused, useLocalSearchParams } from "expo-router";
import { Filter, Radio, WifiOff } from "lucide-react-native";
import { memo, useCallback, useState } from "react";
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { ActivityHeatmapCard } from "@/components/analytics/activity-heatmap-card";
import { CustomRangeCard } from "@/components/analytics/custom-range-card";
import { DimensionCard } from "@/components/analytics/dimension-card";
import { KpiStrip } from "@/components/analytics/kpi-strip";
import { LinkFilterModal } from "@/components/analytics/link-filter-modal";
import { LiveTrafficView } from "@/components/analytics/live-traffic-view";
import { TopLinksCard } from "@/components/analytics/top-links-card";
import { VisitTrendCard } from "@/components/analytics/visit-trend-card";
import {
  AnalyticsSkeleton,
  EmptyState,
  ErrorBanner,
  FilterPill,
  IconButton,
  SlidingSegmentedControl,
  type SegmentOption,
} from "@/components/ui";
import { useAnalytics } from "@/lib/analytics/use-analytics";
import type { StatsDimension, StatsRangePreset } from "@/lib/api/types";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";

type AnalyticsMode = "overview" | "live";

const RANGE_OPTIONS: readonly SegmentOption<StatsRangePreset>[] = [
  { value: "today", label: "Today" },
  { value: "last7d", label: "7 Days" },
  { value: "last30d", label: "30 Days" },
  { value: "custom", label: "Custom" },
];

interface AnalyticsIosHeaderProps {
  headerTitle: string;
  isLive: boolean;
  hasSlugFilter: boolean;
  positiveColor: string;
  onToggleLive: () => void;
  onOpenFilter: () => void;
}

const AnalyticsIosHeader = memo(function AnalyticsIosHeader({
  headerTitle,
  isLive,
  hasSlugFilter,
  positiveColor,
  onToggleLive,
  onOpenFilter,
}: AnalyticsIosHeaderProps) {
  return (
    <>
      <Stack.Title large>{headerTitle}</Stack.Title>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          accessibilityLabel={
            isLive ? "Switch to Overview analytics" : "Switch to Live feed"
          }
          icon="dot.radiowaves.left.and.right"
          onPress={onToggleLive}
          selected={isLive}
          tintColor={isLive ? positiveColor : undefined}
          variant={isLive ? "prominent" : "plain"}
        >
          Live
        </Stack.Toolbar.Button>
        <Stack.Toolbar.Button
          accessibilityLabel="Filter by link"
          icon={
            hasSlugFilter
              ? "line.3.horizontal.decrease.circle.fill"
              : "line.3.horizontal.decrease.circle"
          }
          onPress={onOpenFilter}
          selected={hasSlugFilter}
        >
          Filter
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    </>
  );
});

export default function AnalyticsScreen() {
  const { slug: routeSlug } = useLocalSearchParams<{ slug?: string }>();
  const { colors } = useAppTheme();
  const layout = useAdaptiveLayout();
  const isFocused = useIsFocused();

  const [mode, setMode] = useState<AnalyticsMode>("overview");
  const [dimension, setDimension] = useState<StatsDimension>("country");
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  const isLive = mode === "live";
  const analytics = useAnalytics(routeSlug, dimension, !isLive);

  const toggleLiveMode = useCallback(() => {
    Haptics.selectionAsync().catch(() => {});
    setMode((m) => (m === "live" ? "overview" : "live"));
  }, []);

  const openFilterModal = useCallback(() => {
    setFilterModalOpen(true);
  }, []);

  const clearSlug = () => {
    analytics.setSlugFilter(undefined);
    if (routeSlug) router.setParams({ slug: undefined });
  };

  const clearAll = () => {
    analytics.clearAllFilters();
    if (routeSlug) router.setParams({ slug: undefined });
  };

  const topSlugs =
    analytics.state.phase === "ready"
      ? analytics.state.data.topLinks.map((r) => r.name)
      : [];

  const openLinkBySlug = useCallback((slug: string) => {
    const clean = slug.replace(/^\/+/, "");
    router.navigate({
      pathname: "/(tabs)/links/[id]",
      params: { id: clean, slug: clean },
    });
  }, []);

  const headerTitle = analytics.filters.slug
    ? `/${analytics.filters.slug}`
    : isLive
      ? "Live"
      : "Analytics";

  return (
    <>
      {Platform.OS === "ios" ? (
        <AnalyticsIosHeader
          hasSlugFilter={Boolean(analytics.filters.slug)}
          headerTitle={headerTitle}
          isLive={isLive}
          onOpenFilter={openFilterModal}
          onToggleLive={toggleLiveMode}
          positiveColor={colors.positive}
        />
      ) : (
        <>
          <Stack.Title large>{headerTitle}</Stack.Title>
          <Stack.Screen
            options={{
              headerRight: () => (
                <View style={styles.androidHeaderRight}>
                  <Pressable
                    accessibilityLabel={
                      isLive ? "Switch to Overview" : "Switch to Live"
                    }
                    onPress={toggleLiveMode}
                    style={({ pressed }) => [
                      styles.livePillBtn,
                      {
                        backgroundColor: isLive
                          ? colors.positiveBg
                          : colors.surfaceMuted,
                        borderColor: isLive ? colors.positive : colors.border,
                        opacity: pressed ? 0.72 : 1,
                      },
                    ]}
                  >
                    <Radio
                      color={isLive ? colors.positive : colors.fg}
                      size={14}
                      strokeWidth={2.2}
                    />
                    <Text
                      style={[
                        styles.livePillText,
                        { color: isLive ? colors.positive : colors.fg },
                      ]}
                    >
                      Live
                    </Text>
                  </Pressable>

                  <IconButton
                    accessibilityLabel="Filter by link"
                    onPress={openFilterModal}
                    size={36}
                    variant={analytics.filters.slug ? "primary" : "ghost"}
                  >
                    <Filter
                      color={
                        analytics.filters.slug ? colors.primaryFg : colors.fg
                      }
                      size={18}
                      strokeWidth={2}
                    />
                  </IconButton>
                </View>
              ),
            }}
          />
        </>
      )}

      <ScrollView
        contentContainerStyle={[
          styles.content,
          {
            paddingLeft: layout.paddingLeft,
            paddingRight: layout.paddingRight,
          },
        ]}
        contentInsetAdjustmentBehavior="automatic"
        refreshControl={
          mode === "overview" ? (
            <RefreshControl
              onRefresh={() => analytics.reload("pull")}
              refreshing={
                analytics.state.phase === "ready" &&
                analytics.state.sync === "refreshing"
              }
              tintColor={colors.muted}
            />
          ) : undefined
        }
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: colors.bg }}
      >
        {analytics.activeFilterChips.length > 0 ? (
          <ScrollView
            contentContainerStyle={styles.chipsRow}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            {analytics.activeFilterChips.map((chip) => (
              <FilterPill
                active
                key={chip.key}
                label={chip.label}
                mono={chip.key === "slug"}
                onPress={() =>
                  chip.key === "slug"
                    ? clearSlug()
                    : analytics.removeFilter(chip.key)
                }
                removable
              />
            ))}
            {analytics.activeFilterChips.length > 1 ? (
              <FilterPill label="Clear All" onPress={clearAll} />
            ) : null}
          </ScrollView>
        ) : null}

        {isLive ? (
          <LiveTrafficView
            enabled={isLive && isFocused}
            filters={analytics.filters}
            onOpenLink={openLinkBySlug}
          />
        ) : (
          <>
            <SlidingSegmentedControl
              onChange={analytics.setPreset}
              options={RANGE_OPTIONS}
              value={analytics.preset}
            />

            {analytics.preset === "custom" ? (
              <CustomRangeCard
                end={analytics.customEnd}
                onApply={analytics.applyCustomRange}
                onChangeEnd={analytics.setCustomEnd}
                onChangeStart={analytics.setCustomStart}
                start={analytics.customStart}
              />
            ) : null}

            {analytics.state.phase === "ready" && analytics.state.error ? (
              <ErrorBanner
                message={analytics.state.error}
                onRetry={() => analytics.reload("auto")}
              />
            ) : null}

            {analytics.state.phase === "loading" ? (
              <AnalyticsSkeleton />
            ) : analytics.state.phase === "error" ? (
              <EmptyState
                actionLabel="Retry"
                description={analytics.state.message}
                icon={
                  <WifiOff color={colors.muted} size={22} strokeWidth={1.8} />
                }
                onAction={() => analytics.reload("auto")}
                title="Couldn't load analytics"
              />
            ) : layout.isRegularWidth ? (
              <View
                style={[
                  styles.twoColGrid,
                  { gap: layout.foldGap },
                  analytics.state.sync === "swapping" && styles.swappingDim,
                ]}
              >
                <View style={styles.gridCol}>
                  <KpiStrip
                    counters={analytics.state.data.counters}
                    previousCounters={analytics.state.data.previousCounters}
                  />

                  <VisitTrendCard
                    range={analytics.windowRange}
                    unit={analytics.windowRange.unit}
                    views={analytics.state.data.views}
                  />

                  {analytics.state.data.heatmapRows !== null ? (
                    <ActivityHeatmapCard
                      rows={analytics.state.data.heatmapRows}
                    />
                  ) : null}
                </View>

                <View style={styles.gridCol}>
                  {!analytics.filters.slug &&
                  analytics.state.data.topLinks.length > 0 ? (
                    <TopLinksCard
                      onFilterSlug={analytics.setSlugFilter}
                      onOpenLinkDetail={openLinkBySlug}
                      rows={analytics.state.data.topLinks}
                    />
                  ) : null}

                  <DimensionCard
                    activeFilterValue={analytics.filters[dimension]}
                    dimension={dimension}
                    error={analytics.dimensionState.error}
                    loading={analytics.dimensionState.loading}
                    onDimensionChange={setDimension}
                    onRetry={analytics.retryDimension}
                    onToggleFilter={analytics.toggleCrossFilter}
                    rows={analytics.dimensionState.rows}
                    totalVisits={analytics.state.data.counters.visits}
                  />
                </View>
              </View>
            ) : (
              <View
                style={[
                  styles.cardsStack,
                  analytics.state.sync === "swapping" && styles.swappingDim,
                ]}
              >
                <KpiStrip
                  counters={analytics.state.data.counters}
                  previousCounters={analytics.state.data.previousCounters}
                />

                <VisitTrendCard
                  range={analytics.windowRange}
                  unit={analytics.windowRange.unit}
                  views={analytics.state.data.views}
                />

                {!analytics.filters.slug &&
                analytics.state.data.topLinks.length > 0 ? (
                  <TopLinksCard
                    onFilterSlug={analytics.setSlugFilter}
                    onOpenLinkDetail={openLinkBySlug}
                    rows={analytics.state.data.topLinks}
                  />
                ) : null}

                <DimensionCard
                  activeFilterValue={analytics.filters[dimension]}
                  dimension={dimension}
                  error={analytics.dimensionState.error}
                  loading={analytics.dimensionState.loading}
                  onDimensionChange={setDimension}
                  onRetry={analytics.retryDimension}
                  onToggleFilter={analytics.toggleCrossFilter}
                  rows={analytics.dimensionState.rows}
                  totalVisits={analytics.state.data.counters.visits}
                />

                {analytics.state.data.heatmapRows !== null ? (
                  <ActivityHeatmapCard
                    rows={analytics.state.data.heatmapRows}
                  />
                ) : null}
              </View>
            )}
          </>
        )}
      </ScrollView>

      <LinkFilterModal
        onClose={() => setFilterModalOpen(false)}
        onSelect={(slug) => {
          if (slug) {
            analytics.setSlugFilter(slug);
            if (routeSlug && routeSlug !== slug) {
              router.setParams({ slug: undefined });
            }
          } else {
            clearSlug();
          }
        }}
        selectedSlug={analytics.filters.slug}
        topSlugs={topSlugs}
        visible={filterModalOpen}
      />
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 8,
    paddingBottom: 40,
    gap: BKLIT_SPACING.cardGap,
  },
  twoColGrid: {
    flexDirection: "row",
    alignItems: "flex-start",
  },
  gridCol: {
    flex: 1,
    gap: BKLIT_SPACING.cardGap,
  },
  chipsRow: {
    flexDirection: "row",
    gap: 8,
    paddingVertical: 2,
  },
  cardsStack: {
    gap: BKLIT_SPACING.cardGap,
  },
  swappingDim: {
    opacity: 0.6,
  },
  androidHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  livePillBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: BKLIT_RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  livePillText: {
    fontSize: 12,
    fontWeight: "600",
  },
});
