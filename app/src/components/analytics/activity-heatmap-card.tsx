import { MousePointerClick, Users } from 'lucide-react-native'
import { memo, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { HeatmapCells, HeatmapChart, heatmapRamp, type HeatmapCell } from '@/components/charts'
import {
  BklitCard,
  CompactSegmented,
  useChartHaptics,
  type CompactSegmentOption,
} from '@/components/ui'
import {
  buildHeatmapGrid,
  createHeatmapLevelMapper,
  getWeekdaysMon,
} from '@/lib/analytics/chart-data'
import type { HeatmapRow } from '@/lib/api/types'
import { formatCompactNumber, formatVisitCount } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'

type HeatmapMetric = 'visits' | 'visitors'

interface ActivityHeatmapCardProps {
  rows?: HeatmapRow[]
}

const HOUR_TICKS = ['00:00', '06:00', '12:00', '18:00', '23:00'] as const

export const ActivityHeatmapCard = memo(function ActivityHeatmapCard({
  rows,
}: ActivityHeatmapCardProps) {
  const { colors, chartTheme, isDark } = useAppTheme()
  const { locale, t } = useI18n()
  const [metric, setMetric] = useState<HeatmapMetric>('visits')
  const [active, setActive] = useState<HeatmapCell | null>(null)
  const weekdayLabels = useMemo(
    () => getWeekdaysMon(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale],
  )

  const { columns, maxCount } = useMemo(() => buildHeatmapGrid(rows ?? [], metric), [rows, metric])
  const levelFor = useMemo(() => createHeatmapLevelMapper(maxCount), [maxCount])
  const { onActiveIndexChange } = useChartHaptics()

  const metricOptions = useMemo<readonly CompactSegmentOption<HeatmapMetric>[]>(
    () => [
      {
        value: 'visits',
        accessibilityLabel: t('analytics.visits'),
        icon: (active) => <MousePointerClick size={15} color={active ? colors.fg : colors.muted} />,
      },
      {
        value: 'visitors',
        accessibilityLabel: t('analytics.visitors'),
        icon: (active) => <Users size={15} color={active ? colors.fg : colors.muted} />,
      },
    ],
    [colors.fg, colors.muted, t],
  )

  const metricColor = metric === 'visitors' ? chartTheme.lineSecondary : chartTheme.linePrimary

  const levels = useMemo(() => heatmapRamp(metricColor, isDark), [metricColor, isDark])
  const tick = [styles.hourLabel, { color: colors.muted }]
  return (
    <BklitCard
      note={t('analytics.heatmap.note')}
      title={t('analytics.heatmap.title')}
      variant="chart"
      right={<CompactSegmented onChange={setMetric} options={metricOptions} value={metric} />}
    >
      <View style={styles.grid} pointerEvents={rows ? 'auto' : 'none'}>
        <View style={styles.weekdays}>
          {weekdayLabels.map((day) => (
            <View style={styles.day} key={day}>
              <Text maxFontSizeMultiplier={1.1} style={tick}>
                {day}
              </Text>
            </View>
          ))}
        </View>
        <View style={styles.plot}>
          <HeatmapChart
            animationDuration={500}
            levelColors={levels}
            data={columns}
            gap={2}
            levelFor={levelFor}
            margin={{ top: 0, left: 0, right: 0 }}
            onActiveIndexChange={onActiveIndexChange}
            onActiveCellChange={setActive}
            theme={chartTheme}
          >
            <HeatmapCells cornerRadius={3} />
          </HeatmapChart>
        </View>
      </View>
      <View style={styles.hourTicks}>
        {HOUR_TICKS.map((label) => (
          <Text key={label} style={tick}>
            {label}
          </Text>
        ))}
      </View>
      <View style={styles.legend}>
        {active ? (
          <Text style={[styles.readout, { color: colors.fg }]}>
            {weekdayLabels[active.row]} {String(active.column).padStart(2, '0')}:00 ·{' '}
            {metric === 'visitors'
              ? t('analytics.heatmap.tooltip_visitors', {
                  count: formatCompactNumber(active.count),
                })
              : formatVisitCount(active.count)}
          </Text>
        ) : (
          <>
            <Text style={tick}>{t('analytics.heatmap.quiet')}</Text>
            {levels.map((color, index) => (
              <View key={index} style={[styles.swatch, { backgroundColor: color }]} />
            ))}
            <Text style={tick}>{t('analytics.heatmap.peak')}</Text>
          </>
        )}
      </View>
    </BklitCard>
  )
})

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', marginTop: 8, marginRight: 8 },
  weekdays: { width: 32, paddingBottom: 2, transform: [{ translateY: -1 }] },
  day: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  plot: { flex: 1, aspectRatio: 24 / 7, marginBottom: 2 },
  legend: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    alignItems: 'center',
    gap: 4,
    marginRight: 8,
    marginTop: 6,
    minHeight: 20,
  },
  swatch: { width: 10, height: 10, borderRadius: 2 },
  readout: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  hourTicks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 32,
    paddingRight: 8,
    marginTop: 2,
  },
  hourLabel: {
    fontSize: 10,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
})
