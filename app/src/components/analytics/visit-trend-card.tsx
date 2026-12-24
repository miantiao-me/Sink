import { memo, useMemo } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import {
  Area,
  AreaChart,
  ChartTooltip,
  SegmentBackground,
  SegmentChangeBadge,
  SegmentLineFrom,
  SegmentLineTo,
  XAxis,
} from '@/components/charts'
import { BklitCard, SkeletonBox, useChartHaptics } from '@/components/ui'
import type { StatsBucket, ViewDataPoint } from '@/lib/api/types'
import { buildChartPoints, formatChartTooltipDate, formatCompactNumber } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'

interface VisitTrendCardProps {
  views?: ViewDataPoint[]
  range: { start: number; end: number }
  unit: StatsBucket
}

export const VisitTrendCard = memo(function VisitTrendCard({
  views,
  range,
  unit,
}: VisitTrendCardProps) {
  const { chartTheme } = useAppTheme()
  const { locale, t } = useI18n()
  const haptics = useChartHaptics()

  const data = useMemo(() => views && buildChartPoints(views, range, unit), [range, unit, views])

  const formatTooltipDate = useMemo(
    () => (date: Date) => formatChartTooltipDate(date, unit),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale, unit],
  )

  return (
    <BklitCard note={t('analytics.trend.note')} title={t('analytics.trend.title')} variant="chart">
      <View style={styles.legend}>
        <LegendChip color={chartTheme.linePrimary} label={t('analytics.visits')} />
        <LegendChip color={chartTheme.lineSecondary} label={t('analytics.visitors')} />
      </View>
      {data ? (
        <AreaChart
          data={data}
          aspectRatio={1.6}
          animationDuration={500}
          margin={{ top: 28 }}
          theme={chartTheme}
          {...haptics}
        >
          <SegmentBackground trendKey="visits" />
          <Area dataKey="visits" fillOpacity={0.14} label={t('analytics.visits')} />
          <Area
            dataKey="visitors"
            fillOpacity={0.08}
            label={t('analytics.visitors')}
            strokeWidth={1.5}
          />
          <SegmentLineFrom trendKey="visits" />
          <SegmentLineTo trendKey="visits" />
          <XAxis />
          <ChartTooltip formatLabel={formatTooltipDate} formatValue={formatCompactNumber} />
          <SegmentChangeBadge valueKey="visits" />
        </AreaChart>
      ) : (
        <SkeletonBox height={200} width="100%" style={styles.plot} />
      )}
    </BklitCard>
  )
})

function LegendChip({ color, label }: { color: string; label: string }) {
  const { colors } = useAppTheme()
  return (
    <View style={styles.legendItem}>
      <View style={[styles.swatch, { backgroundColor: color }]} />
      <Text style={[styles.legendText, { color: colors.muted }]}>{label}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  plot: { height: 'auto', aspectRatio: 1.6 },
  legend: {
    justifyContent: 'flex-end',
    paddingHorizontal: 8,
    flexWrap: 'wrap',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  swatch: {
    width: 8,
    height: 3,
    borderRadius: 2,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '500',
  },
})
