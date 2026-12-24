import * as Haptics from 'expo-haptics'
import { router, Stack, useIsFocused, useLocalSearchParams } from 'expo-router'
import { useHeaderHeight } from 'expo-router/react-navigation'
import { WifiOff } from 'lucide-react-native'
import { useCallback, useMemo, useState } from 'react'
import { Platform, RefreshControl, ScrollView, StyleSheet, View } from 'react-native'
import Animated, {
  useAnimatedScrollHandler,
  useSharedValue,
  useAnimatedStyle,
} from 'react-native-reanimated'

import { ActivityHeatmapCard } from '@/components/analytics/activity-heatmap-card'
import {
  AnalyticsAndroidHeaderActions,
  AnalyticsIosHeader,
} from '@/components/analytics/analytics-header'
import { CustomRangeCard } from '@/components/analytics/custom-range-card'
import { DimensionCard } from '@/components/analytics/dimension-card'
import { KpiStrip } from '@/components/analytics/kpi-strip'
import { LinkFilterModal } from '@/components/analytics/link-filter-modal'
import { LiveTrafficView } from '@/components/analytics/live-traffic-view'
import { TopLinksCard } from '@/components/analytics/top-links-card'
import { VisitTrendCard } from '@/components/analytics/visit-trend-card'
import { EmptyState, ErrorBanner, FilterPill, GlassSurface } from '@/components/ui'
import { useAnalytics } from '@/lib/analytics/use-analytics'
import { useLiveAnalytics } from '@/lib/analytics/use-live-analytics'
import type { StatsDimension, StatsRangePreset } from '@/lib/api/types'
import type { AppMessageKey } from '@/lib/i18n'
import { useI18n } from '@/lib/i18n/provider'
import { useAdaptiveLayout } from '@/lib/theme/layout'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

type AnalyticsMode = 'overview' | 'live'

const RANGE_OPTIONS: readonly {
  value: StatsRangePreset
  labelKey: AppMessageKey
}[] = [
  { value: 'today', labelKey: 'analytics.range.today' },
  { value: 'last24h', labelKey: 'analytics.range.last24h' },
  { value: 'thisWeek', labelKey: 'analytics.range.thisWeek' },
  { value: 'last7d', labelKey: 'analytics.range.last7d' },
  { value: 'thisMonth', labelKey: 'analytics.range.thisMonth' },
  { value: 'last30d', labelKey: 'analytics.range.last30d' },
  { value: 'last90d', labelKey: 'analytics.range.last90d' },
  { value: 'custom', labelKey: 'analytics.range.custom' },
]

export default function AnalyticsScreen() {
  const { slug: routeSlug } = useLocalSearchParams<{ slug?: string }>()
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const layout = useAdaptiveLayout()
  const isFocused = useIsFocused()

  const [mode, setMode] = useState<AnalyticsMode>('overview')
  const [dimension, setDimension] = useState<StatsDimension>('country')
  const [filterModalOpen, setFilterModalOpen] = useState(false)

  const isLive = mode === 'live'
  const analytics = useAnalytics(routeSlug, dimension, !isLive)
  const live = useLiveAnalytics({ enabled: isLive, isFocused, filters: analytics.filters })
  const hasActiveFilters = analytics.activeFilterChips.length > 0

  // The iOS large title collapses over the scroll view, above its native sticky edge.
  const headerHeight = useHeaderHeight()
  const topInset = Platform.OS === 'ios' ? headerHeight : 0
  const scrollY = useSharedValue(-topInset)
  const onScroll = useAnimatedScrollHandler((event) => {
    scrollY.value = event.contentOffset.y
  })
  const stickyStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.max(0, scrollY.value + topInset - styles.content.paddingTop) }],
  }))

  const backdropStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, (scrollY.value + topInset - styles.content.paddingTop) / 12)),
  }))

  const toggleLiveMode = useCallback(() => {
    Haptics.selectionAsync().catch(() => {})
    setMode((m) => (m === 'live' ? 'overview' : 'live'))
  }, [])

  const openFilterModal = useCallback(() => {
    setFilterModalOpen(true)
  }, [])

  const clearSlug = () => {
    analytics.setSlugFilter(undefined)
    if (routeSlug) router.setParams({ slug: undefined })
  }

  const clearAll = () => {
    analytics.clearAllFilters()
    if (routeSlug) router.setParams({ slug: undefined })
  }

  const topLinks = analytics.state.phase === 'ready' ? analytics.state.data.topLinks : undefined
  const topSlugs = topLinks?.status === 'ready' ? topLinks.rows.slice(0, 10).map((r) => r.name) : []

  const openLinkBySlug = useCallback((slug: string) => {
    const clean = slug.replace(/^\/+/, '')
    router.navigate({
      pathname: '/(tabs)/links/[id]',
      params: { id: clean, slug: clean },
    })
  }, [])

  const headerTitle = analytics.filters.slug
    ? `/${analytics.filters.slug}`
    : isLive
      ? t('analytics.live')
      : t('analytics.title')

  const androidScreenOptions = useMemo(
    () => ({
      headerRight: () => (
        <AnalyticsAndroidHeaderActions
          hasActiveFilters={hasActiveFilters}
          isLive={isLive}
          onOpenFilter={openFilterModal}
          onToggleLive={toggleLiveMode}
        />
      ),
    }),
    [hasActiveFilters, isLive, openFilterModal, toggleLiveMode],
  )

  const renderOverviewCards = () => {
    const data = analytics.state.phase === 'ready' ? analytics.state.data : undefined
    const swapping = analytics.state.phase === 'ready' && analytics.state.sync === 'swapping'

    const kpiStrip = (
      <KpiStrip counters={data?.counters} previousCounters={data?.previousCounters} />
    )
    const trendCard = (
      <VisitTrendCard
        range={analytics.windowRange}
        unit={analytics.windowRange.unit}
        views={data?.views}
      />
    )
    const topLinksCard = !analytics.filters.slug ? (
      <TopLinksCard
        onFilterSlug={analytics.setSlugFilter}
        onOpenLinkDetail={openLinkBySlug}
        state={data?.topLinks ?? { status: 'loading' }}
        onRetry={() => analytics.reload()}
      />
    ) : null
    const dimensionCard = (
      <DimensionCard
        activeFilterValue={analytics.filters[dimension]}
        dimension={dimension}
        dimensionState={analytics.dimensionState}
        onDimensionChange={setDimension}
        onRetry={analytics.retryDimension}
        onToggleFilter={analytics.toggleCrossFilter}
        totalVisits={data?.counters.visits}
      />
    )
    const heatmapCard =
      data?.heatmapRows !== null ? <ActivityHeatmapCard rows={data?.heatmapRows} /> : null

    if (layout.isRegularWidth) {
      return (
        <View style={[styles.twoColGrid, { gap: layout.foldGap }, swapping && styles.swappingDim]}>
          <View style={styles.gridCol}>
            {kpiStrip}
            {trendCard}
            {heatmapCard}
          </View>
          <View style={styles.gridCol}>
            {topLinksCard}
            {dimensionCard}
          </View>
        </View>
      )
    }

    return (
      <View style={[styles.cardsStack, swapping && styles.swappingDim]}>
        {kpiStrip}
        {trendCard}
        {topLinksCard}
        {dimensionCard}
        {heatmapCard}
      </View>
    )
  }

  return (
    <>
      {Platform.OS === 'ios' ? (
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
          <Stack.Screen options={androidScreenOptions} />
        </>
      )}

      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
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
              if (mode === 'live') {
                void live.pullRefresh()
              } else {
                analytics.reload('pull')
              }
            }}
            refreshing={
              mode === 'live'
                ? live.refreshing
                : analytics.state.phase === 'ready' && analytics.state.sync === 'refreshing'
            }
            tintColor={colors.muted}
          />
        }
        showsVerticalScrollIndicator={false}
        style={{ backgroundColor: colors.bg }}
      >
        {hasActiveFilters ? (
          <Animated.View style={[styles.sticky, stickyStyle]}>
            <Animated.View
              pointerEvents="none"
              style={[
                styles.backdrop,
                { left: -layout.paddingLeft, right: -layout.paddingRight },
                backdropStyle,
              ]}
            >
              <GlassSurface hideFallbackBorder style={styles.material} />
            </Animated.View>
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
                  mono={chip.key === 'slug'}
                  onPress={() =>
                    chip.key === 'slug' ? clearSlug() : analytics.removeFilter(chip.key)
                  }
                  removable
                />
              ))}
              {analytics.activeFilterChips.length > 1 ? (
                <FilterPill label={t('analytics.clear_all')} onPress={clearAll} />
              ) : null}
            </ScrollView>
          </Animated.View>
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
                    Haptics.selectionAsync().catch(() => {})
                    analytics.setPreset(opt.value)
                  }}
                />
              ))}
            </ScrollView>

            {analytics.preset === 'custom' ? (
              <CustomRangeCard
                end={analytics.customEnd}
                onApply={analytics.applyCustomRange}
                onChangeEnd={analytics.setCustomEnd}
                onChangeStart={analytics.setCustomStart}
                start={analytics.customStart}
              />
            ) : null}

            {analytics.state.phase === 'ready' && analytics.state.error ? (
              <ErrorBanner
                message={analytics.state.error}
                onRetry={() => analytics.reload('auto')}
              />
            ) : null}

            {analytics.state.phase === 'error' ? (
              <EmptyState
                actionLabel={t('common.retry')}
                description={analytics.state.message}
                icon={<WifiOff color={colors.muted} size={22} strokeWidth={1.8} />}
                onAction={() => analytics.reload('auto')}
                title={t('analytics.load_error_title')}
              />
            ) : (
              renderOverviewCards()
            )}
          </>
        )}
      </Animated.ScrollView>

      <LinkFilterModal
        onClose={() => setFilterModalOpen(false)}
        onSelect={(slug) => {
          if (slug) {
            analytics.setSlugFilter(slug)
            if (routeSlug && routeSlug !== slug) {
              router.setParams({ slug: undefined })
            }
          } else {
            clearSlug()
          }
        }}
        selectedSlug={analytics.filters.slug}
        topSlugs={topSlugs}
        visible={filterModalOpen}
      />
    </>
  )
}

const styles = StyleSheet.create({
  backdrop: { position: 'absolute', top: 0, bottom: 0, overflow: 'hidden' },
  material: { position: 'absolute', inset: -12 },
  sticky: { zIndex: 1, paddingVertical: 4 },
  content: {
    paddingTop: 8,
    paddingBottom: BKLIT_SPACING.screen,
    gap: BKLIT_SPACING.cardGap,
  },
  twoColGrid: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  gridCol: {
    flex: 1,
    gap: BKLIT_SPACING.cardGap,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  cardsStack: {
    gap: BKLIT_SPACING.cardGap,
  },
  swappingDim: {
    opacity: 0.6,
  },
})
