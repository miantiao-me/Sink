import * as Haptics from 'expo-haptics'
import { BarChart2, CircleDot, List, RotateCw } from 'lucide-react-native'
import { memo, useMemo, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import {
  BklitCard,
  CompactSegmented,
  FilterPill,
  AnalyticsSkeleton,
  SkeletonBox,
  type CompactSegmentOption,
} from '@/components/ui'
import { canFilterDimensionValue, type DimensionLoadState } from '@/lib/analytics/use-analytics'
import type { MetricRow, StatsDimension } from '@/lib/api/types'
import {
  countryFlag,
  formatCompactNumber,
  formatDimensionName,
  formatVisitShare,
} from '@/lib/formatters'
import type { AppMessageKey } from '@/lib/i18n'
import { useI18n } from '@/lib/i18n/provider'
import { ALL_DIMENSIONS, DIMENSION_LABEL_KEYS } from '@/lib/stats'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

import { DimensionCharts } from './dimension-charts'
import { RankingRows } from './ranking-chart'

type ViewMode = 'list' | 'bar' | 'ring'

const EMPTY_ROWS: MetricRow[] = []

const MODE_NOTE_KEYS: Record<ViewMode, AppMessageKey> = {
  list: 'analytics.dimension.note_list',
  bar: 'analytics.dimension.note_bar',
  ring: 'analytics.dimension.note_ring',
}

interface DimensionCardProps {
  dimension: StatsDimension
  onDimensionChange: (dim: StatsDimension) => void
  dimensionState: DimensionLoadState
  totalVisits?: number
  onRetry?: () => void
  activeFilterValue?: string
  onToggleFilter: (dimension: StatsDimension, rawName: string) => void
}

export const DimensionCard = memo(function DimensionCard({
  dimension,
  onDimensionChange,
  dimensionState,
  totalVisits,
  onRetry,
  activeFilterValue,
  onToggleFilter,
}: DimensionCardProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const [mode, setMode] = useState<ViewMode>('list')

  const rows = dimensionState.status === 'ready' ? dimensionState.rows : EMPTY_ROWS
  const rowsSum = useMemo(() => rows.reduce((sum, r) => sum + r.count, 0), [rows])
  const totalCount = totalVisits !== undefined && totalVisits > rowsSum ? totalVisits : rowsSum
  const visibleRows = useMemo(() => rows.slice(0, 10), [rows])
  const title = t(DIMENSION_LABEL_KEYS[dimension]) || t('analytics.dimension.fallback')

  const modeOptions = useMemo<readonly CompactSegmentOption<ViewMode>[]>(
    () => [
      {
        value: 'list',
        accessibilityLabel: t('analytics.dimension.view_list'),
        icon: (active) => (
          <List color={active ? colors.fg : colors.muted} size={15} strokeWidth={2.2} />
        ),
      },
      {
        value: 'bar',
        accessibilityLabel: t('analytics.dimension.view_bar'),
        icon: (active) => (
          <BarChart2 color={active ? colors.fg : colors.muted} size={15} strokeWidth={2.2} />
        ),
      },
      {
        value: 'ring',
        accessibilityLabel: t('analytics.dimension.view_ring'),
        icon: (active) => (
          <CircleDot color={active ? colors.fg : colors.muted} size={15} strokeWidth={2.2} />
        ),
      },
    ],
    [colors.fg, colors.muted, t],
  )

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
            label={t(DIMENSION_LABEL_KEYS[dim])}
            onPress={() => onDimensionChange(dim)}
          />
        ))}
      </ScrollView>

      <BklitCard
        note={t(MODE_NOTE_KEYS[mode])}
        right={<CompactSegmented onChange={setMode} options={modeOptions} size="sm" value={mode} />}
        title={title}
        variant={mode === 'list' ? 'default' : 'chart'}
      >
        {dimensionState.status === 'loading' ? (
          mode === 'list' ? (
            <View style={styles.listBody}>
              <AnalyticsSkeleton count={10} />
            </View>
          ) : mode === 'bar' ? (
            <View style={styles.barLoading}>
              <SkeletonBox height={200} width="100%" />
              <SkeletonBox height={34} width="80%" radius={17} />
            </View>
          ) : (
            <View style={styles.ringLoading}>
              <View style={styles.ringPlot}>
                <SkeletonBox
                  width="100%"
                  height={270}
                  radius={135}
                  style={{ height: 'auto', aspectRatio: 1 }}
                />
              </View>
              {[0, 1, 2, 3, 4].map((i) => (
                <View key={i} style={styles.legendRow}>
                  <SkeletonBox width="40%" height={14} />
                  <SkeletonBox width={40} height={14} />
                </View>
              ))}
            </View>
          )
        ) : dimensionState.status === 'error' ? (
          <Pressable onPress={onRetry} style={styles.errorState}>
            <RotateCw color={colors.muted} size={15} strokeWidth={2} />
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              {t('detail.tap_to_retry', { message: dimensionState.message })}
            </Text>
          </Pressable>
        ) : rows.length === 0 ? (
          <View style={styles.center}>
            <Text style={[styles.emptyText, { color: colors.muted }]}>
              {t('analytics.dimension.no_data')}
            </Text>
          </View>
        ) : mode === 'list' ? (
          <View style={styles.listBody}>
            <RankingRows rows={visibleRows}>
              {visibleRows.map((row, idx) => {
                const canFilter = canFilterDimensionValue(dimension, row.name)
                const isSelected = canFilter && activeFilterValue === row.name
                const pct = formatVisitShare(row.count, totalCount)

                return (
                  <View key={`${dimension}-${idx}-${row.name}`}>
                    <Pressable
                      disabled={!canFilter}
                      onPress={() => {
                        if (!canFilter) return
                        Haptics.selectionAsync().catch(() => {})
                        onToggleFilter(dimension, row.name)
                      }}
                      style={({ pressed }) => [
                        styles.metricRow,
                        {
                          backgroundColor: isSelected
                            ? colors.surfaceMuted
                            : canFilter && pressed
                              ? colors.surfacePressed
                              : 'transparent',
                        },
                      ]}
                    >
                      <View style={styles.metricTop}>
                        <View style={styles.metricNameWrap}>
                          {dimension === 'country' ? (
                            <Text style={styles.flag}>{countryFlag(row.name)}</Text>
                          ) : null}
                          <Text
                            numberOfLines={1}
                            style={[
                              styles.metricName,
                              {
                                color: colors.fg,
                                fontWeight: isSelected ? '700' : '500',
                              },
                            ]}
                          >
                            {formatDimensionName(row.name, dimension)}
                          </Text>
                        </View>
                        <View style={styles.metricRight}>
                          <Text style={[styles.metricCount, { color: colors.fg }]}>
                            {formatCompactNumber(row.count)}
                          </Text>
                          <Text style={[styles.metricPct, { color: colors.subtle }]}>{pct}</Text>
                        </View>
                      </View>
                    </Pressable>
                  </View>
                )
              })}
            </RankingRows>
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
  )
})

const styles = StyleSheet.create({
  section: { gap: BKLIT_SPACING.cardGap },
  dimStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  barLoading: { gap: 8, paddingBottom: 2 },
  ringLoading: { paddingTop: 4, alignItems: 'center', gap: 2 },
  ringPlot: { width: '100%', maxWidth: 270, marginBottom: 10 },
  legendRow: {
    height: 44,
    width: '100%',
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  center: {
    paddingVertical: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorState: {
    paddingVertical: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  emptyText: { fontSize: 13 },
  listBody: { paddingBottom: 4 },
  metricRow: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingBottom: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  metricTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 20,
  },
  metricNameWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  flag: { fontSize: 15 },
  metricName: { fontSize: 14, flexShrink: 1 },
  metricRight: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  metricPct: { minWidth: 46, textAlign: 'right', fontSize: 11, fontVariant: ['tabular-nums'] },
  metricCount: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    minWidth: 36,
    textAlign: 'right',
  },
})
