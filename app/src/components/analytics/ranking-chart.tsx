import { useState, type ReactNode } from 'react'
import { StyleSheet, View } from 'react-native'

import { Bar, BarChart, BarXAxis, ChartTooltip, Grid } from '@/components/charts'
import { ChartContext } from '@/components/charts/chart-context'
import { useChartHaptics } from '@/components/ui'
import type { MetricRow, StatsDimension } from '@/lib/api/types'
import { formatCompactNumber, formatDimensionName } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

import { ChartText } from './chart-text'

export function RankingChart({
  rows,
  dimension,
}: {
  rows: MetricRow[]
  dimension?: StatsDimension
}) {
  const { chartTheme } = useAppTheme()
  const { locale, t } = useI18n()
  const haptics = useChartHaptics()
  const data = rows.map((row, index) => ({
    name: `${index + 1}. ${dimension ? formatDimensionName(row.name, dimension) : row.name}`,
    count: row.count,
  }))
  return (
    <BarChart
      data={data}
      height={200}
      margin={{ top: 12, bottom: 28 }}
      theme={chartTheme}
      barGap={0.32}
      animationDuration={500}
      onActiveIndexChange={haptics.onActiveIndexChange}
    >
      <Grid numTicksRows={3} />
      <Bar
        showValue
        valueLabelFormatter={formatCompactNumber}
        dataKey="count"
        fill={chartTheme.linePrimary}
        label={t('analytics.visits')}
        lineCap={4}
      />
      <ChartText context={ChartContext} locale={locale}>
        <BarXAxis formatLabel={(_, index) => String(index + 1)} />
        <ChartTooltip showDots={false} showDatePill={false} formatValue={formatCompactNumber} />
      </ChartText>
    </BarChart>
  )
}

// Native Bklit lays out vertical bars. Rotate one shared plot behind the pressable rows.
export function RankingRows({
  rows,
  children,
  links = false,
}: {
  rows: MetricRow[]
  children: ReactNode
  links?: boolean
}) {
  const { chartTheme } = useAppTheme()
  const [size, setSize] = useState({ width: 0, height: 0 })
  return (
    <View>
      {children}
      <View
        pointerEvents="none"
        style={[styles.plot, links && styles.links]}
        onLayout={(event) => setSize(event.nativeEvent.layout)}
      >
        {size.width > 0 && size.height > 0 && (
          <BarChart
            data={rows.map(({ name, count }) => ({ name, count }))}
            height={size.width}
            style={{ width: size.height, transform: [{ rotate: '90deg' }] }}
            theme={chartTheme}
            margin={{ top: 0, right: 0, bottom: 0, left: 0 }}
            barWidth={8}
            barGap={0}
            animationDuration={500}
          >
            <Bar dataKey="count" fill={chartTheme.linePrimary} lineCap={4} />
          </BarChart>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  plot: {
    position: 'absolute',
    inset: 0,
    marginHorizontal: BKLIT_SPACING.cardPad,
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ translateY: 10 }],
  },
  links: { marginRight: BKLIT_SPACING.cardPad + 44 },
})
