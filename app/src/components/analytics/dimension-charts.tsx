import * as Haptics from 'expo-haptics'
import { useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { Ring, RingChart, RingGrid } from '@/components/charts'
import { useChartHaptics } from '@/components/ui'
import { toBarMetricData, toRingMetricData } from '@/lib/analytics/chart-data'
import { canFilterDimensionValue } from '@/lib/analytics/dimensions'
import type { MetricRow, StatsDimension } from '@/lib/api/types'
import { formatCompactNumber, formatVisitShare } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'

import { RankingChart } from './ranking-chart'

interface DimensionChartsProps {
  height: number
  totalCount: number
  mode: 'bar' | 'ring'
  dimension: StatsDimension
  rows: MetricRow[]
  activeFilterValue?: string
  onToggleFilter: (dimension: StatsDimension, rawName: string) => void
}

export function DimensionCharts({
  height,
  totalCount,
  mode,
  dimension,
  rows,
  activeFilterValue,
  onToggleFilter,
}: DimensionChartsProps) {
  const { colors, chartTheme } = useAppTheme()
  const { locale, t } = useI18n()
  const haptics = useChartHaptics()

  const barData = useMemo(
    () => toBarMetricData(rows, dimension),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [dimension, locale, rows],
  )
  const ringData = useMemo(
    () => toRingMetricData(rows, dimension, chartTheme.series, totalCount),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [chartTheme.series, dimension, locale, rows, totalCount],
  )

  const [active, setActive] = useState<number | null>(null)
  const items =
    mode === 'bar'
      ? barData.map((item) => ({
          label: item.fullName,
          rawName: item.rawName,
          value: item.count,
          color: chartTheme.linePrimary,
        }))
      : ringData
  const plotHeight = height - Math.ceil(items.length / 2) * 44 - 8
  const current = active === null ? undefined : items[active]

  return (
    <View style={styles.wrap}>
      <View style={{ height: plotHeight, justifyContent: 'center', alignItems: 'center' }}>
        {mode === 'bar' ? (
          <RankingChart
            rows={rows.slice(0, items.length)}
            dimension={dimension}
            height={plotHeight}
          />
        ) : (
          <View
            style={{
              width: '100%',
              maxWidth: Math.min(plotHeight, 270),
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <RingChart
              baseInnerRadius={56}
              data={ringData}
              onActiveIndexChange={(index) => {
                setActive(index)
                haptics.onActiveIndexChange(index)
              }}
              padding={10}
              ringGap={4}
              strokeWidth={11}
              theme={chartTheme}
              trackColor={colors.surfaceMuted}
            >
              <RingGrid showLabels={false} />
              {ringData.map((item, index) => (
                <Ring animate={false} index={index} key={`${item.rawName}-${index}`} />
              ))}
            </RingChart>
            <View pointerEvents="none" style={styles.center}>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.total, { color: colors.fg }]}
              >
                {formatCompactNumber(
                  current?.value ?? ringData.reduce((sum, item) => sum + item.value, 0),
                )}
              </Text>
              <Text
                numberOfLines={1}
                adjustsFontSizeToFit
                style={[styles.caption, { color: colors.muted }]}
              >
                {current ? current.label : t('analytics.dimension.top_visits')}
              </Text>
            </View>
          </View>
        )}
      </View>
      <View style={styles.legend}>
        {items.map((item, idx) => {
          const canFilter = canFilterDimensionValue(dimension, item.rawName)
          const selected = canFilter && activeFilterValue === item.rawName
          return (
            <Pressable
              accessibilityRole={canFilter ? 'button' : undefined}
              accessibilityState={canFilter ? { selected } : undefined}
              disabled={!canFilter}
              key={`${item.label}-${idx}`}
              onPress={() => {
                if (!canFilter) return
                Haptics.selectionAsync().catch(() => {})
                onToggleFilter(dimension, item.rawName)
              }}
              style={({ pressed }) => [
                styles.legendItem,
                {
                  backgroundColor: selected
                    ? colors.surfaceMuted
                    : canFilter && pressed
                      ? colors.surfacePressed
                      : 'transparent',
                },
              ]}
            >
              {mode === 'bar' ? (
                <Text style={[styles.legendVal, { color: colors.muted }]}>{idx + 1}.</Text>
              ) : (
                <View style={[styles.dot, { backgroundColor: item.color }]} />
              )}
              <Text
                numberOfLines={1}
                style={[
                  styles.legendLabel,
                  {
                    color: colors.fg,
                    fontWeight: selected ? '700' : '500',
                  },
                ]}
              >
                {item.label}
              </Text>
              <Text style={[styles.legendVal, { color: colors.muted }]}>
                {mode === 'ring'
                  ? formatVisitShare(item.value, totalCount)
                  : formatCompactNumber(item.value)}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 10, paddingBottom: 4, gap: 8 },
  center: { position: 'absolute', width: 64, alignItems: 'center' },
  total: { fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'] },
  caption: { fontSize: 11, fontVariant: ['tabular-nums'] },
  legend: { flexDirection: 'row', flexWrap: 'wrap' },
  legendItem: {
    width: '50%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  legendLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  legendVal: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
  },
})
