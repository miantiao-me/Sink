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
} from "@/components/ui";
import { useAnalytics } from "@/lib/analytics/use-analytics";
import { useLiveAnalytics } from "@/lib/analytics/use-live-analytics";
import type { StatsDimension, StatsRangePreset } from "@/lib/api/types";
import type { AppMessageKey } from "@/lib/i18n";
import { useI18n } from "@/lib/i18n/provider";
import { useAdaptiveLayout } from "@/lib/theme/layout";
import { useAppTheme } from "@/lib/theme/provider";
import { BKLIT_RADIUS, BKLIT_SPACING } from "@/lib/theme/tokens";

type AnalyticsMode = "overview" | "live";

const RANGE_OPTIONS: readonly {
  value: StatsRangePreset;
  labelKey: AppMessageKey;
}[] = [
  { value: "today", labelKey: "analytics.range.today" },
  { value: "last24h", labelKey: "analytics.range.last24h" },
  { value: "thisWeek", labelKey: "analytics.range.thisWeek" },
  { value: "last7d", labelKey: "analytics.range.last7d" },
  { value: "thisMonth", labelKey: "analytics.range.thisMonth" },
  { value: "last30d", labelKey: "analytics.range.last30d" },
  { value: "last90d", labelKey: "analytics.range.last90d" },
  { value: "custom", labelKey: "analytics.range.custom" },
];

interface AnalyticsIosHeaderProps {
  headerTitle: string;
  isLive: boolean;
  hasActiveFilters: boolean;
  positiveColor: string;
  onToggleLive: () => void;
  onOpenFilter: () => void;
}

const AnalyticsIosHeader = memo(function AnalyticsIosHeader({
  headerTitle,
  isLive,
  hasActiveFilters,
  positiveColor,
  onToggleLive,
  onOpenFilter,
}: AnalyticsIosHeaderProps) {
  const { t } = useI18n();
  return (
    <>
      <Stack.Title large>{headerTitle}</Stack.Title>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          accessibilityLabel={
            isLive
              ? t("analytics.switch_to_overview")
              : t("analytics.switch_to_live")
          }
          icon="dot.radiowaves.left.and.right"
          onPress={onToggleLive}
          selected={isLive}
          tintColor={isLive ? positiveColor : undefined}
          variant={isLive ? "prominent" : "plain"}
        >
          {t("analytics.live")}
        </Stack.Toolbar.Button>
        <Stack.Toolbar.Button
          accessibilityLabel={t("analytics.filter_by_link")}
          icon={
            hasActiveFilters
              ? "line.3.horizontal.decrease.circle.fill"
              : "line.3.horizontal.decrease.circle"
          }
          onPress={onOpenFilter}
          selected={hasActiveFilters}
        >
          {t("analytics.filter")}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    </>
  );
});

export default function AnalyticsScreen() {
  const { slug: routeSlug } = useLocalSearchParams<{ slug?: string }>();
  const { colors } = useAppTheme();
  const { t } = useI18n();
  const layout = useAdaptiveLayout();
  const isFocused = useIsFocused();

  const [mode, setMode] = useState<AnalyticsMode>("overview");
  const [dimension, setDimension] = useState<StatsDimension>("country");
  const [filterModalOpen, setFilterModalOpen] = useState(false);

  const isLive = mode === "live";
  const analytics = useAnalytics(routeSlug, dimension, !isLive);
  const live = useLiveAnalytics({ enabled: isLive, isFocused, filters: analytics.filters });
  const hasActiveFilters = analytics.activeFilterChips.length > 0;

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
      ? t("analytics.live")
      : t("analytics.title");

  return (
    <>
      {Platform.OS === "ios" ? (
        <AnalyticsIosHeader
          hasActiveFilters={hasActiveFilters}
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
                      isLive
                        ? t("analytics.switch_to_overview")
                        : t("analytics.switch_to_live")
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
                      {t("analytics.live")}
                    </Text>
                  </Pressable>

                  <IconButton
                    accessibilityLabel={t("analytics.filter_by_link")}
                    onPress={openFilterModal}
                    size={36}
                    variant={hasActiveFilters ? "primary" : "ghost"}
                  >
                    <Filter
                      color={hasActiveFilters ? colors.primaryFg : colors.fg}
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
          <RefreshControl
            onRefresh={() => {
              if (mode === "live") {
                void live.pullRefresh();
              } else {
                void analytics.reload("pull");
              }
            }}
            refreshing={
              mode === "live"
                ? live.refreshing
                : analytics.state.phase === "ready" &&
                  analytics.state.sync === "refreshing"
            }
            tintColor={colors.muted}
          />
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
              <FilterPill label={t("analytics.clear_all")} onPress={clearAll} />
            ) : null}
          </ScrollView>
        ) : null}

        {isLive ? (
          <LiveTrafficView live={live} onOpenLink={openLinkBySlug} />
        ) : (
          <>
            <ScrollView
              contentContainerStyle={styles.chipsRow}
              horizontal
              showsHorizontalScrollIndicator={false}
            >
              {RANGE_OPTIONS.map((opt) => (
                <FilterPill
                  active={analytics.preset === opt.value}
                  key={opt.value}
                  label={t(opt.labelKey)}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {});
                    analytics.setPreset(opt.value);
                  }}
                />
              ))}
            </ScrollView>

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
                actionLabel={t("common.retry")}
                description={analytics.state.message}
                icon={
                  <WifiOff color={colors.muted} size={22} strokeWidth={1.8} />
                }
                onAction={() => analytics.reload("auto")}
                title={t("analytics.load_error_title")}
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
