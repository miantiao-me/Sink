import { useCallback, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  ChartTooltip,
  Grid,
  SegmentBackground,
  SegmentLineFrom,
  SegmentLineTo,
} from '@/components/charts'
import { useChartHaptics } from '@/components/ui'
import type { StatsBucket } from '@/lib/api/types'
import { type ChartPoint, formatChartTooltipDate, formatCompactNumber } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS } from '@/lib/theme/tokens'

import { getFormatLocale } from '../../../../shared/config/locales'
import { ChartTicks } from './chart-text'

export const TREND_ASPECT_RATIO = 1.6

export type TrendMode = 'area' | 'bar'

export function VisitTrendChart({
  data,
  unit,
  mode = 'area',
  height,
}: {
  data: ChartPoint[]
  unit: StatsBucket
  mode?: TrendMode
  height?: number
}) {
  const { chartTheme } = useAppTheme()
  const { locale, t } = useI18n()
  const { onActiveIndexChange: tickHaptics, onSelectionChange } = useChartHaptics()
  const [selection, setSelection] = useState<{ start: number; end: number } | null>(null)
  const [activeIndex, setActiveIndex] = useState<number | null>(null)
  const onActiveIndexChange = useCallback(
    (index: number | null) => {
      if (index !== null) setSelection(null)
      setActiveIndex(index)
      tickHaptics(index)
    },
    [tickHaptics],
  )
  const tickFormatter = new Intl.DateTimeFormat(
    getFormatLocale(locale),
    unit === 'day'
      ? { month: 'short', day: 'numeric' }
      : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
  )
  const tickCount = Math.min(data.length, 4)
  const ticks = Array.from({ length: tickCount }, (_, i) =>
    tickFormatter.format(
      data[Math.round((i * (data.length - 1)) / Math.max(tickCount - 1, 1))].date,
    ),
  )
  const first = selection && data[selection.start]?.visits
  const last = selection && data[selection.end]?.visits
  const delta = first && last != null ? (last - first) / first : 0
  const chart = {
    height,
    aspectRatio: TREND_ASPECT_RATIO,
    animationDuration: 400,
    margin: { top: 28, bottom: 32 },
    theme: chartTheme,
  }
  const visits = { dataKey: 'visits', label: t('analytics.visits') } as const
  const visitors = { dataKey: 'visitors', label: t('analytics.visitors') } as const
  const point = activeIndex === null ? undefined : data[activeIndex]

  return (
    <View>
      {mode === 'bar' ? (
        <BarChart
          {...chart}
          data={data}
          xDataKey="time"
          groupGap={data.length > 24 ? 0 : 1}
          onActiveIndexChange={onActiveIndexChange}
        >
          <Grid numTicksRows={3} />
          <Bar {...visits} fill={chartTheme.linePrimary} lineCap={4} />
          <Bar {...visitors} fill={chartTheme.lineSecondary} lineCap={4} />
        </BarChart>
      ) : (
        <AreaChart
          {...chart}
          data={data}
          onActiveIndexChange={onActiveIndexChange}
          onSelectionChange={(range) => {
            setSelection(range)
            onSelectionChange()
          }}
        >
          <Grid numTicksRows={3} />
          <SegmentBackground trendKey="visits" />
          <Area {...visits} fillOpacity={0.32} />
          <Area {...visitors} fillOpacity={0.22} strokeWidth={1.75} />
          <SegmentLineFrom trendKey="visits" />
          <SegmentLineTo trendKey="visits" />
          <ChartTooltip showPanel={false} showDatePill={false} />
        </AreaChart>
      )}
      <ChartTicks
        labels={ticks}
        barGap={mode === 'bar' && tickCount === data.length ? 0.2 : undefined}
      />
      {mode === 'area' && selection && selection.start !== selection.end && last != null && (
        <Text
          pointerEvents="none"
          style={[styles.change, { color: delta >= 0 ? chartTheme.positive : chartTheme.negative }]}
        >
          {new Intl.NumberFormat(getFormatLocale(locale), {
            style: 'percent',
            signDisplay: 'always',
            minimumFractionDigits: 1,
          }).format(delta)}
        </Text>
      )}
      {point && activeIndex !== null ? (
        // Native Text uses the OS font fallback for localized labels and counts.
        <View
          pointerEvents="none"
          style={[
            styles.tooltip,
            activeIndex < data.length / 2 ? styles.right : styles.left,
            {
              backgroundColor: chartTheme.tooltipBackground,
              borderColor: chartTheme.tooltipBorder,
            },
          ]}
        >
          <Text style={[styles.date, { color: chartTheme.tooltipForeground }]}>
            {formatChartTooltipDate(point.date, unit)}
          </Text>
          {[visits, visitors].map(({ dataKey, label }, index) => (
            <View key={dataKey} style={styles.row}>
              <View style={[styles.dot, { backgroundColor: chartTheme.series[index] }]} />
              <Text style={[styles.label, { color: chartTheme.tooltipMuted }]}>{label}</Text>
              <Text style={[styles.value, { color: chartTheme.tooltipForeground }]}>
                {formatCompactNumber(point[dataKey])}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  )
}
const styles = StyleSheet.create({
  change: {
    position: 'absolute',
    top: 4,
    alignSelf: 'center',
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  tooltip: {
    position: 'absolute',
    top: 28,
    borderRadius: BKLIT_RADIUS.control,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '85%',
    paddingHorizontal: 12,
    paddingVertical: 8,
    gap: 4,
  },
  left: { left: 16 },
  right: { right: 16 },
  date: { fontSize: 13, fontWeight: '600', marginBottom: 3 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3 },
  label: { fontSize: 13, flexShrink: 1 },
  value: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'], marginLeft: 'auto' },
})
