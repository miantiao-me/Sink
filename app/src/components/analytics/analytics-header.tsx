import { Stack } from 'expo-router'
import { Filter, Radio } from 'lucide-react-native'
import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { IconButton } from '@/components/ui'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_RADIUS } from '@/lib/theme/tokens'

interface AnalyticsIosHeaderProps {
  headerTitle: string
  isLive: boolean
  hasActiveFilters: boolean
  positiveColor: string
  onToggleLive: () => void
  onOpenFilter: () => void
}

export const AnalyticsIosHeader = memo(function AnalyticsIosHeader({
  headerTitle,
  isLive,
  hasActiveFilters,
  positiveColor,
  onToggleLive,
  onOpenFilter,
}: AnalyticsIosHeaderProps) {
  const { t } = useI18n()
  return (
    <>
      <Stack.Title large>{headerTitle}</Stack.Title>
      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Button
          accessibilityLabel={
            isLive ? t('analytics.switch_to_overview') : t('analytics.switch_to_live')
          }
          icon="dot.radiowaves.left.and.right"
          onPress={onToggleLive}
          selected={isLive}
          tintColor={isLive ? positiveColor : undefined}
          variant={isLive ? 'prominent' : 'plain'}
        >
          {t('analytics.live')}
        </Stack.Toolbar.Button>
        <Stack.Toolbar.Button
          accessibilityLabel={t('analytics.filter_by_link')}
          icon={
            hasActiveFilters
              ? 'line.3.horizontal.decrease.circle.fill'
              : 'line.3.horizontal.decrease.circle'
          }
          onPress={onOpenFilter}
          selected={hasActiveFilters}
        >
          {t('analytics.filter')}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    </>
  )
})

interface AnalyticsAndroidHeaderActionsProps {
  isLive: boolean
  hasActiveFilters: boolean
  onToggleLive: () => void
  onOpenFilter: () => void
}

export function AnalyticsAndroidHeaderActions({
  isLive,
  hasActiveFilters,
  onToggleLive,
  onOpenFilter,
}: AnalyticsAndroidHeaderActionsProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()

  return (
    <View style={styles.androidHeaderRight}>
      <Pressable
        accessibilityLabel={
          isLive ? t('analytics.switch_to_overview') : t('analytics.switch_to_live')
        }
        onPress={onToggleLive}
        style={({ pressed }) => [
          styles.livePillBtn,
          {
            backgroundColor: isLive ? colors.positiveBg : colors.surfaceMuted,
            borderColor: isLive ? colors.positive : colors.border,
            opacity: pressed ? 0.72 : 1,
          },
        ]}
      >
        <Radio color={isLive ? colors.positive : colors.fg} size={14} strokeWidth={2.2} />
        <Text style={[styles.livePillText, { color: isLive ? colors.positive : colors.fg }]}>
          {t('analytics.live')}
        </Text>
      </Pressable>

      <IconButton
        accessibilityLabel={t('analytics.filter_by_link')}
        onPress={onOpenFilter}
        size={36}
        variant={hasActiveFilters ? 'primary' : 'ghost'}
      >
        <Filter color={hasActiveFilters ? colors.primaryFg : colors.fg} size={18} strokeWidth={2} />
      </IconButton>
    </View>
  )
}

const styles = StyleSheet.create({
  androidHeaderRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  livePillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: BKLIT_RADIUS.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  livePillText: {
    fontSize: 12,
    fontWeight: '600',
  },
})
