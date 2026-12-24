import { useMemo, useState, type ReactNode } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { Bar, BarChart, ChartTooltip, Grid } from '@/components/charts'
import { useChartHaptics } from '@/components/ui'
import type { MetricRow, StatsDimension } from '@/lib/api/types'
import { formatCompactNumber, formatDimensionName } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

import { ChartTicks } from './chart-text'

const BAR_GAP = 0.32

export function RankingChart({
  rows,
  dimension,
  height,
}: {
  rows: MetricRow[]
  height: number
  dimension: StatsDimension
}) {
  const { chartTheme } = useAppTheme()
  const { t } = useI18n()
  const haptics = useChartHaptics()
  const [active, setActive] = useState<number | null>(null)
  const data = rows.map((row, index) => ({
    name: `${index + 1}. ${formatDimensionName(row.name, dimension)}`,
    count: row.count,
  }))
  return (
    <View style={{ width: '100%' }}>
      <BarChart
        data={data}
        height={height}
        margin={{ top: 30, bottom: 28 }}
        theme={chartTheme}
        barGap={BAR_GAP}
        animationDuration={300}
        onActiveIndexChange={(index) => {
          setActive(index)
          haptics.onActiveIndexChange(index)
        }}
      >
        <Grid numTicksRows={3} />
        <Bar
          dataKey="count"
          fill={chartTheme.linePrimary}
          label={t('analytics.visits')}
          lineCap={4}
        />
        <ChartTooltip showPanel={false} showDatePill={false} />
      </BarChart>
      <ChartTicks barGap={BAR_GAP} labels={rows.map((_, i) => String(i + 1))} />
      {active !== null && data[active] && (
        <View style={styles.readout} pointerEvents="none">
          <Text numberOfLines={1} style={{ flexShrink: 1, color: chartTheme.foreground }}>
            {data[active].name}
          </Text>
          <Text style={{ color: chartTheme.foreground, fontVariant: ['tabular-nums'] }}>
            {formatCompactNumber(data[active].count)}
          </Text>
        </View>
      )}
    </View>
  )
}

// Native Bklit lays out vertical bars. Rotate one shared plot behind the pressable rows.
export function RankingRows({
  rows,
  visibleCount = rows.length,
  children,
  links = false,
}: {
  rows: MetricRow[]
  visibleCount?: number
  children: ReactNode
  links?: boolean
}) {
  const { chartTheme } = useAppTheme()
  const [size, setSize] = useState({ width: 0, rowHeight: 0 })
  const data = useMemo(() => rows.map(({ name, count }) => ({ name, count })), [rows])
  // Keep the full plot in place while the list reveals or hides its last rows.
  const plotLength = size.rowHeight * data.length
  return (
    <View>
      {children}
      <View
        pointerEvents="none"
        style={[styles.plot, links && styles.links]}
        onLayout={({
          nativeEvent: {
            layout: { width, height },
          },
        }) => {
          const rowHeight = visibleCount > 0 ? height / visibleCount : 0
          setSize((prev) =>
            prev.width === width && prev.rowHeight === rowHeight ? prev : { width, rowHeight },
          )
        }}
      >
        {size.width > 0 && plotLength > 0 && (
          <BarChart
            data={data}
            height={size.width}
            style={{
              position: 'absolute',
              width: plotLength,
              left: (size.width - plotLength) / 2,
              top: (plotLength - size.width) / 2,
              transform: [{ rotate: '90deg' }],
            }}
            theme={chartTheme}
            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
            barWidth={8}
            barGap={0}
          >
            <Bar animate={false} dataKey="count" fill={chartTheme.linePrimary} lineCap={4} />
          </BarChart>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  readout: {
    position: 'absolute',
    top: 0,
    left: 8,
    right: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  plot: {
    position: 'absolute',
    inset: 0,
    marginHorizontal: BKLIT_SPACING.cardPad,
    overflow: 'hidden',
    transform: [{ translateY: 10 }],
  },
  links: { marginRight: BKLIT_SPACING.cardPad + 44 },
})
