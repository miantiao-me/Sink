import { StyleSheet, Text, View } from 'react-native'

import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'

import { formatCompactCount } from '../../../../shared/utils/number'

export function CounterText({
  value,
  color,
  fontSize = 22,
}: {
  value: number
  color: string
  fontSize?: number
}) {
  const { locale } = useI18n()
  return (
    <Text
      adjustsFontSizeToFit
      numberOfLines={1}
      maxFontSizeMultiplier={1.2}
      style={[styles.counter, { color, fontSize }]}
    >
      {formatCompactCount(value, locale)}
    </Text>
  )
}

export function ChartTicks({
  labels,
  barGap,
  left = 16,
}: {
  labels: string[]
  barGap?: number
  left?: number
}) {
  const { colors } = useAppTheme()
  return (
    <View pointerEvents="none" style={[styles.ticks, { left }]}>
      {barGap !== undefined && <View style={{ flex: barGap / 2 }} />}
      {labels.map((label, index) => (
        <Text
          key={index}
          numberOfLines={1}
          adjustsFontSizeToFit
          maxFontSizeMultiplier={1.2}
          style={[
            styles.tick,
            {
              color: colors.muted,
              textAlign:
                barGap !== undefined || labels.length === 1
                  ? 'center'
                  : index === 0
                    ? 'left'
                    : index === labels.length - 1
                      ? 'right'
                      : 'center',
            },
          ]}
        >
          {label}
        </Text>
      ))}
      {barGap !== undefined && <View style={{ flex: barGap / 2 }} />}
    </View>
  )
}

const styles = StyleSheet.create({
  counter: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  ticks: { position: 'absolute', bottom: 8, right: 16, flexDirection: 'row', alignItems: 'center' },
  tick: { flex: 1, fontSize: 11, fontVariant: ['tabular-nums'] },
})
