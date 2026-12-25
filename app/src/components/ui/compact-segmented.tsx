import * as Haptics from 'expo-haptics'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { useAppTheme } from '@/lib/theme/provider'

export interface CompactSegmentOption<T extends string> {
  value: T
  label?: string
  accessibilityLabel?: string
  icon?: (active: boolean) => ReactNode
}

interface CompactSegmentedProps<T extends string> {
  options: readonly CompactSegmentOption<T>[]
  value: T
  onChange: (value: T) => void
  size?: 'xs' | 'sm'
}

export function CompactSegmented<T extends string>({
  options,
  value,
  onChange,
  size = 'xs',
}: CompactSegmentedProps<T>) {
  const { colors } = useAppTheme()

  return (
    <View
      style={[
        styles.track,
        size === 'sm' ? styles.trackSm : styles.trackXs,
        { backgroundColor: colors.segmentTrack },
      ]}
    >
      {options.map((opt) => {
        const active = opt.value === value
        const iconOnly = Boolean(opt.icon && !opt.label)
        return (
          <Pressable
            accessibilityLabel={opt.accessibilityLabel ?? opt.label}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            hitSlop={8}
            key={opt.value}
            onPress={() => {
              if (active) return
              Haptics.selectionAsync().catch(() => {})
              onChange(opt.value)
            }}
            style={[
              styles.btn,
              size === 'sm' ? (iconOnly ? styles.btnIconSm : styles.btnSm) : styles.btnXs,
              active && {
                backgroundColor: colors.segmentThumb,
                borderColor: colors.border,
                borderWidth: StyleSheet.hairlineWidth,
              },
            ]}
          >
            {opt.icon ? (
              opt.icon(active)
            ) : (
              <Text
                maxFontSizeMultiplier={1.25}
                style={[
                  size === 'sm' ? styles.labelSm : styles.labelXs,
                  { color: active ? colors.fg : colors.muted },
                ]}
              >
                {opt.label}
              </Text>
            )}
          </Pressable>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    gap: 2,
  },
  trackXs: {
    padding: 2,
    borderRadius: 9,
  },
  trackSm: {
    padding: 3,
    borderRadius: 10,
  },
  btn: {
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnXs: {
    minWidth: 34,
    minHeight: 28,
    paddingHorizontal: 8,
  },
  btnSm: {
    minWidth: 38,
    minHeight: 30,
    paddingHorizontal: 8,
  },
  btnIconSm: {
    width: 34,
    height: 30,
  },
  labelXs: {
    fontSize: 11,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  labelSm: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
})
