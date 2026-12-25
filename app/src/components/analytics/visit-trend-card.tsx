import { ChartArea, BarChart2 } from 'lucide-react-native'
import { memo, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { BklitCard, CompactSegmented, SkeletonBox } from '@/components/ui'
import type { StatsBucket, ViewDataPoint } from '@/lib/api/types'
import { buildChartPoints } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'

import { TREND_ASPECT_RATIO, VisitTrendChart, type TrendMode } from './visit-trend-chart'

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
  const { chartTheme, colors } = useAppTheme()
  const { t } = useI18n()
  const [mode, setMode] = useState<TrendMode>('area')

  const data = useMemo(() => views && buildChartPoints(views, range, unit), [range, unit, views])

  return (
    <BklitCard
      note={mode === 'area' ? t('analytics.trend.note') : t('detail.activity_note')}
      title={t('analytics.trend.title')}
      variant="chart"
      right={
        <CompactSegmented<TrendMode>
          value={mode}
          onChange={setMode}
          options={[
            {
              value: 'area',
              accessibilityLabel: t('analytics.trend.area'),
              icon: (active) => <ChartArea size={15} color={active ? colors.fg : colors.muted} />,
            },
            {
              value: 'bar',
              accessibilityLabel: t('analytics.dimension.view_bar'),
              icon: (active) => <BarChart2 size={15} color={active ? colors.fg : colors.muted} />,
            },
          ]}
        />
      }
    >
      <View style={styles.legend}>
        <LegendChip color={chartTheme.linePrimary} label={t('analytics.visits')} />
        <LegendChip color={chartTheme.lineSecondary} label={t('analytics.visitors')} />
      </View>
      {views?.length === 0 ? (
        <View style={[styles.plot, styles.empty]}>
          <Text style={{ color: colors.muted }}>{t('analytics.dimension.no_data')}</Text>
        </View>
      ) : data ? (
        <VisitTrendChart key={mode} data={data} mode={mode} unit={unit} />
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
  empty: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  plot: { height: 'auto', aspectRatio: TREND_ASPECT_RATIO },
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
