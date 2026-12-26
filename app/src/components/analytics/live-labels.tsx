import { useEffect, useState } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import Animated, { useAnimatedStyle, useAnimatedReaction } from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'

import { type LiveChartContextValue, useLiveChart } from '@/components/charts'
import { liveY } from '@/components/charts/live-math'
import { useLiveYTicks } from '@/components/charts/live-y-axis'
import { formatCompactNumber, formatVisitCount } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'

import { getFormatLocale } from '../../../../shared/config/locales'
import { ChartTicks } from './chart-text'

export type AxisState = Pick<
  LiveChartContextValue,
  'plot' | 'yMin' | 'yMax' | 'nowMs' | 'leadingMs' | 'tickMs' | 'activePoint' | 'value'
> & { ticks: number[] }

// Skia owns the animated scales. Only send tick changes to the native text layer.
export function LiveAxisBridge({ onChange }: { onChange: (state: AxisState) => void }) {
  const { plot, yMin, yMax, nowMs, leadingMs, tickMs, activePoint, value } = useLiveChart()
  const ticks = useLiveYTicks({ allowDecimals: false })
  useEffect(() => {
    onChange({ plot, yMin, yMax, nowMs, leadingMs, tickMs, activePoint, value, ticks })
  }, [plot, yMin, yMax, nowMs, leadingMs, tickMs, activePoint, value, ticks, onChange])
  return null
}

function LiveTick({ axis, tick }: { axis: AxisState; tick: number }) {
  const { plot, yMin, yMax } = axis
  const { colors } = useAppTheme()
  const position = useAnimatedStyle(() => {
    const y = liveY(tick, yMin.value, yMax.value, plot)
    return { opacity: y < plot.top || y > plot.bottom ? 0 : 1, transform: [{ translateY: y - 7 }] }
  })
  return (
    <Animated.Text
      numberOfLines={1}
      adjustsFontSizeToFit
      style={[styles.tick, { color: colors.muted }, position]}
    >
      {formatCompactNumber(tick)}
    </Animated.Text>
  )
}

export function LiveLabels({ axis }: { axis: AxisState }) {
  const { nowMs, tickMs, leadingMs, activePoint, ticks, value } = axis
  const { locale, t } = useI18n()
  const { colors } = useAppTheme()
  const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60000))
  useAnimatedReaction(
    () => Math.floor(nowMs.value / 60000),
    (next, prev) => {
      if (next !== prev) scheduleOnRN(setMinute, next)
    },
  )
  const time = new Intl.DateTimeFormat(getFormatLocale(locale), {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  })
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {ticks
        .filter((tick) => tick >= 0)
        .map((tick) => (
          <LiveTick axis={axis} tick={tick} key={tick} />
        ))}
      <ChartTicks
        left={axis.plot.left}
        labels={[3, 2, 1, 0].map((i) => time.format(minute * 60000 + leadingMs - i * tickMs))}
      />
      <Text style={[styles.readout, { color: colors.fg }]}>
        {activePoint
          ? time.format(activePoint.time * 1000) + ' · ' + formatVisitCount(activePoint.value)
          : t('analytics.live_per_min', { count: formatCompactNumber(value) })}
      </Text>
    </View>
  )
}
const styles = StyleSheet.create({
  tick: {
    position: 'absolute',
    top: 0,
    width: 32,
    textAlign: 'right',
    fontSize: 11,
    lineHeight: 14,
    fontVariant: ['tabular-nums'],
  },
  readout: {
    position: 'absolute',
    top: 0,
    right: 16,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
})
