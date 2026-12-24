import * as Haptics from 'expo-haptics'
import { useMemo } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'

import { Ring, RingCenter, RingChart, RingGrid, RingLabels } from '@/components/charts'
import { RingContext } from '@/components/charts/ring-context'
import { FilterPill, useChartHaptics } from '@/components/ui'
import { canFilterDimensionValue } from '@/lib/analytics/use-analytics'
import type { MetricRow, StatsDimension } from '@/lib/api/types'
import { formatCompactNumber, formatVisitShare } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { toBarMetricData, toRingMetricData } from '@/lib/stats'
import { useAppTheme } from '@/lib/theme/provider'

import { ChartText, needsChartFont } from './chart-text'
import { RankingChart } from './ranking-chart'
interface DimensionChartsProps {
  totalCount: number
  mode: 'bar' | 'ring'
  dimension: StatsDimension
  rows: MetricRow[]
  activeFilterValue?: string
  onToggleFilter?: (dimension: StatsDimension, rawName: string) => void
}

export function DimensionCharts({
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

  if (mode === 'bar') {
    return (
      <View style={styles.barWrap}>
        <RankingChart rows={rows.slice(0, barData.length)} dimension={dimension} />
        {onToggleFilter ? (
          <ScrollView
            contentContainerStyle={styles.filterPills}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            {barData.map((item, idx) => {
              const canFilter = canFilterDimensionValue(dimension, item.rawName)
              if (!canFilter) return null
              const selected = activeFilterValue === item.rawName
              return (
                <FilterPill
                  active={selected}
                  count={formatCompactNumber(item.count)}
                  key={`${item.rawName}-${idx}`}
                  label={`${idx + 1}. ${item.fullName}`}
                  onPress={() => {
                    Haptics.selectionAsync().catch(() => {})
                    onToggleFilter(dimension, item.rawName)
                  }}
                />
              )
            })}
          </ScrollView>
        ) : null}
      </View>
    )
  }

  return (
    <View style={styles.ringWrap}>
      <RingChart
        animationDuration={500}
        baseInnerRadius={44}
        data={ringData.map((row, index) => ({
          ...row,
          label: `#${index + 1} · ${formatVisitShare(row.value, row.maxValue)}`,
        }))}
        onActiveIndexChange={haptics.onActiveIndexChange}
        ringGap={5}
        strokeWidth={11}
        style={styles.ringChart}
        theme={chartTheme}
        trackColor={colors.surfaceMuted}
      >
        <RingGrid />
        {ringData.map((item, index) => (
          <Ring index={index} key={`${item.label}-${index}`} />
        ))}
        <ChartText context={RingContext} locale={locale}>
          <RingLabels colorByRing format={(_, index) => ringData[index].label} />
        </ChartText>
        <RingCenter
          formatValue={formatCompactNumber}
          defaultLabel={
            needsChartFont(locale) ? `Top ${ringData.length}` : t('analytics.dimension.top_visits')
          }
        />
      </RingChart>

      <View style={styles.ringLegend}>
        {ringData.map((item, idx) => {
          const canFilter =
            Boolean(onToggleFilter) && canFilterDimensionValue(dimension, item.rawName)
          const selected = canFilter && activeFilterValue === item.rawName
          return (
            <Pressable
              accessibilityRole={canFilter ? 'button' : undefined}
              accessibilityState={canFilter ? { selected } : undefined}
              disabled={!canFilter}
              key={`${item.label}-${idx}`}
              onPress={() => {
                if (!canFilter || !onToggleFilter) return
                Haptics.selectionAsync().catch(() => {})
                onToggleFilter(dimension, item.rawName)
              }}
              style={({ pressed }) => [
                styles.ringLegendItem,
                {
                  backgroundColor: selected
                    ? colors.surfaceMuted
                    : canFilter && pressed
                      ? colors.surfacePressed
                      : 'transparent',
                },
              ]}
            >
              <View
                style={[styles.ringDot, { backgroundColor: item.color ?? chartTheme.linePrimary }]}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.ringLegendLabel,
                  {
                    color: colors.fg,
                    fontWeight: selected ? '700' : '500',
                  },
                ]}
              >
                {item.label}
              </Text>
              <Text style={[styles.ringLegendVal, { color: colors.muted }]}>
                {formatCompactNumber(item.value)}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  barWrap: {
    gap: 8,
  },
  filterPills: {
    flexDirection: 'row',
    gap: 6,
    paddingHorizontal: 8,
    paddingBottom: 2,
  },
  ringWrap: {
    alignItems: 'center',
    gap: 12,
    paddingTop: 4,
  },
  ringChart: {
    width: '100%',
    maxWidth: 270,
  },
  ringLegend: {
    width: '100%',
    paddingHorizontal: 4,
    gap: 2,
  },
  ringLegendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 8,
    borderRadius: 8,
  },
  ringDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  ringLegendLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
  },
  ringLegendVal: {
    fontSize: 13,
    fontVariant: ['tabular-nums'],
    fontWeight: '600',
  },
})
