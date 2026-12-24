import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  BarXAxis,
  ChartTooltip,
  Grid,
  SegmentBackground,
  SegmentChangeBadge,
  SegmentLineFrom,
  SegmentLineTo,
  XAxis,
} from '@/components/charts'
import { ChartContext } from '@/components/charts/chart-context'
import { useChartHaptics } from '@/components/ui'
import type { StatsBucket } from '@/lib/api/types'
import { type ChartPoint, formatChartTooltipDate, formatCompactNumber } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'

import { ChartText } from './chart-text'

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
  const haptics = useChartHaptics()
  const tickFormatter = new Intl.DateTimeFormat(
    locale,
    unit === 'day'
      ? { month: 'short', day: 'numeric' }
      : { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' },
  )
  const formatTick = (date: Date) => tickFormatter.format(date)
  const chart = {
    height,
    aspectRatio: TREND_ASPECT_RATIO,
    animationDuration: 400,
    margin: { top: 28 },
    theme: chartTheme,
  }
  const visits = { dataKey: 'visits', label: t('analytics.visits') }
  const visitors = { dataKey: 'visitors', label: t('analytics.visitors') }
  if (mode === 'bar') {
    return (
      <BarChart
        {...chart}
        data={data.map((point) => ({ ...point, name: formatChartTooltipDate(point.date, unit) }))}
        groupGap={data.length > 24 ? 0 : 1}
        onActiveIndexChange={haptics.onActiveIndexChange}
      >
        <Grid numTicksRows={3} />
        <Bar {...visits} fill={chartTheme.linePrimary} lineCap={4} />
        <Bar {...visitors} fill={chartTheme.lineSecondary} lineCap={4} />
        <ChartText context={ChartContext} locale={locale}>
          <BarXAxis numTicks={4} formatLabel={(_, index) => formatTick(data[index].date)} />
          <ChartTooltip showDatePill={false} showDots={false} formatValue={formatCompactNumber} />
        </ChartText>
      </BarChart>
    )
  }
  return (
    <AreaChart {...chart} data={data} {...haptics}>
      <Grid numTicksRows={3} />
      <SegmentBackground trendKey="visits" />
      <Area {...visits} fillOpacity={0.32} />
      <Area {...visitors} fillOpacity={0.22} strokeWidth={1.75} />
      <SegmentLineFrom trendKey="visits" />
      <SegmentLineTo trendKey="visits" />
      <ChartText context={ChartContext} locale={locale}>
        <XAxis formatLabel={formatTick} />
        <ChartTooltip
          formatLabel={(date) => formatChartTooltipDate(date, unit)}
          datePillFormat={formatTick}
          formatValue={formatCompactNumber}
        />
      </ChartText>
      <SegmentChangeBadge valueKey="visits" />
    </AreaChart>
  )
}
