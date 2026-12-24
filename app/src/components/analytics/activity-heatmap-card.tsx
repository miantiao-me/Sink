import { memo, useMemo, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import {
  HeatmapCells,
  HeatmapChart,
  HeatmapLegend,
  HeatmapTooltip,
  HeatmapYAxis,
} from '@/components/charts'
import { HeatmapContext } from '@/components/charts/heatmap-context'
import { BklitCard, CompactSegmented, useChartHaptics } from '@/components/ui'
import type { HeatmapRow } from '@/lib/api/types'
import { formatCompactNumber, formatVisitCount } from '@/lib/formatters'
import { getActiveIntlLocale } from '@/lib/i18n'
import { useI18n } from '@/lib/i18n/provider'
import { buildHeatmapGrid, createHeatmapLevelMapper, getWeekdaysMon } from '@/lib/stats'
import { useAppTheme } from '@/lib/theme/provider'

import { ChartText } from './chart-text'

type HeatmapMetric = 'visits' | 'visitors'

interface ActivityHeatmapCardProps {
  rows?: HeatmapRow[]
}

const HOUR_TICKS = ['00:00', '06:00', '12:00', '18:00', '23:00'] as const

export const ActivityHeatmapCard = memo(function ActivityHeatmapCard({
  rows,
}: ActivityHeatmapCardProps) {
  const { colors, chartTheme } = useAppTheme()
  const { locale, t } = useI18n()
  const [metric, setMetric] = useState<HeatmapMetric>('visits')
  const weekdayLabels = useMemo(
    () => getWeekdaysMon(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [locale],
  )

  const { columns, maxCount } = useMemo(() => buildHeatmapGrid(rows ?? [], metric), [rows, metric])
  const levelFor = useMemo(() => createHeatmapLevelMapper(maxCount), [maxCount])
  const { onActiveIndexChange } = useChartHaptics()

  const metricOptions = useMemo(
    () => [
      { value: 'visits' as const, label: t('analytics.visits') },
      { value: 'visitors' as const, label: t('analytics.visitors') },
    ],
    [t],
  )

  const metricColor = metric === 'visitors' ? chartTheme.lineSecondary : chartTheme.linePrimary

  return (
    <BklitCard
      note={t('analytics.heatmap.note')}

      title={t('analytics.heatmap.title')}
      variant="chart"
    >
      <View style={styles.selector}>
        <CompactSegmented onChange={setMetric} options={metricOptions} value={metric} />
      </View>
      <View pointerEvents={rows ? 'auto' : 'none'}>
        <HeatmapChart
          animationDuration={500}
          color={metricColor}
          data={columns}
          gap={2}
          levelFor={levelFor}
          margin={{ top: 8, left: 32, right: 8 }}
          onActiveIndexChange={onActiveIndexChange}
          theme={chartTheme}
        >
          <ChartText context={HeatmapContext} locale={locale}>
            <HeatmapYAxis labels={weekdayLabels} tickFilter="all" />
            <HeatmapCells cornerRadius={3} />
            <HeatmapLegend
              lessLabel={t('analytics.heatmap.quiet')}
              moreLabel={t('analytics.heatmap.peak')}
            />
            <HeatmapTooltip
              formatDate={(d) => d.toLocaleDateString(getActiveIntlLocale(), { weekday: 'long' })}
              formatLabel={(count) =>
                metric === 'visitors'
                  ? t('analytics.heatmap.tooltip_visitors', {
                      count: formatCompactNumber(count),
                    })
                  : formatVisitCount(count)
              }
              formatSubtitle={(d) => `${String(d.getHours()).padStart(2, '0')}:00`}
            />
          </ChartText>
        </HeatmapChart>
      </View>

      <View style={styles.hourTicks}>
        {HOUR_TICKS.map((label) => (
          <Text key={label} style={[styles.hourLabel, { color: colors.subtle }]}>
            {label}
          </Text>
        ))}
      </View>
    </BklitCard>
  )
})

const styles = StyleSheet.create({
  selector: { alignSelf: 'flex-end', marginRight: 8 },
  hourTicks: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: 32,
    paddingRight: 8,
    marginTop: -2,
  },
  hourLabel: {
    fontSize: 10,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
})
