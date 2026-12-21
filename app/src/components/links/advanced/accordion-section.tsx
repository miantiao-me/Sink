import { ChevronDown, ChevronRight } from 'lucide-react-native'
import type { ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { MONO_FONT } from '@/components/ui'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS, BKLIT_SPACING } from '@/lib/theme/tokens'

export function AccordionHeader({
  icon,
  title,
  summary,
  active,
  danger = false,
  open,
  onToggle,
}: {
  icon: ReactNode
  title: string
  summary: string
  active: boolean
  danger?: boolean
  open: boolean
  onToggle: () => void
}) {
  const { colors, chartTheme } = useAppTheme()
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ expanded: open }}
      onPress={onToggle}
      style={({ pressed }) => [
        advancedStyles.accordionRow,
        { backgroundColor: pressed ? colors.surfacePressed : 'transparent' },
      ]}
    >
      <View style={advancedStyles.accordionLeft}>
        <View style={[advancedStyles.iconChip, { backgroundColor: colors.surfaceMuted }]}>
          {icon}
        </View>
        <Text style={[advancedStyles.accordionTitle, { color: colors.fg }]}>{title}</Text>
      </View>
      <View style={advancedStyles.accordionRight}>
        <Text
          numberOfLines={1}
          style={[
            advancedStyles.summary,
            {
              color: danger ? colors.negative : active ? chartTheme.linePrimary : colors.muted,
            },
          ]}
        >
          {summary}
        </Text>
        {open ? (
          <ChevronDown color={colors.subtle} size={16} strokeWidth={2} />
        ) : (
          <ChevronRight color={colors.subtle} size={16} strokeWidth={2} />
        )}
      </View>
    </Pressable>
  )
}

export const advancedStyles = StyleSheet.create({
  accordionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 12,
    minHeight: 52,
  },
  accordionLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  iconChip: {
    width: 30,
    height: 30,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  accordionTitle: { fontSize: 15, fontWeight: '500' },
  accordionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '46%',
  },
  summary: {
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  groupBody: { paddingBottom: 6 },
  flex1: { flex: 1 },
  stackedInput: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingVertical: 11,
    gap: 6,
  },
  labelWithAction: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  subFieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.15,
  },
  input: {
    fontSize: 15,
    paddingVertical: 3,
  },
  mono: { fontFamily: MONO_FONT, fontSize: 13 },
  uploadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 28,
    paddingHorizontal: 10,
    borderRadius: BKLIT_RADIUS.pill,
  },
  uploadLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  helperText: {
    fontSize: 12,
    lineHeight: 17,
  },
})
