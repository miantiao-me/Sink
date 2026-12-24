import { Flame, MousePointerClick, Users, TrendingDown, TrendingUp } from 'lucide-react-native'
import { memo } from 'react'
import { StyleSheet, Text, View } from 'react-native'

import { NumberFlowView } from '@/components/charts'
import { BklitCard, SkeletonBox } from '@/components/ui'
import type { LinkCounters } from '@/lib/api/types'
import { formatCompactNumber } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { computePercentDelta } from '@/lib/stats'
import { useAppTheme } from '@/lib/theme/provider'

interface KpiStripProps {
  counters?: LinkCounters
  previousCounters?: LinkCounters | null
}

export const KpiStrip = memo(function KpiStrip({ counters, previousCounters }: KpiStripProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()

  const items = [
    {
      key: 'visits',
      label: t('analytics.visits'),
      value: counters?.visits,
      prev: previousCounters?.visits,
      icon: MousePointerClick,
    },
    {
      key: 'visitors',
      label: t('analytics.visitors'),
      value: counters?.visitors,
      prev: previousCounters?.visitors,
      icon: Users,
    },
    {
      key: 'referers',
      label: t('analytics.referers'),
      value: counters?.referers,
      prev: previousCounters?.referers,
      icon: Flame,
    },
  ] as const

  return (
    <View style={styles.row}>
      {items.map((item) => {
        const delta =
          item.prev !== undefined && item.value !== undefined
            ? computePercentDelta(item.value, item.prev)
            : null
        const isUp = delta !== null && delta > 0
        const isDown = delta !== null && delta < 0
        const deltaColor = isUp ? colors.positive : isDown ? colors.negative : colors.muted

        return (
          <BklitCard key={item.key} style={styles.card}>
            <View style={styles.labelRow}>
              <item.icon color={colors.muted} size={13} strokeWidth={1.8} />
              <Text
                maxFontSizeMultiplier={1.35}
                numberOfLines={1}
                style={[styles.label, { color: colors.muted }]}
              >
                {item.label}
              </Text>
            </View>

            <View style={styles.value}>
              {item.value === undefined ? (
                <SkeletonBox width="72%" height={22} />
              ) : (
                <NumberFlowView
                  color={colors.fg}
                  fontSize={22}
                  fontWeight="700"
                  format={formatCompactNumber}
                  value={item.value}
                />
              )}
            </View>

            {/* Reserve fixed height so toggling presets with/without deltas never shifts charts below */}
            <View style={styles.deltaRow}>
              {item.value === undefined ? (
                <SkeletonBox width="44%" height={12} />
              ) : delta !== null ? (
                <>
                  {isUp ? (
                    <TrendingUp color={deltaColor} size={11} strokeWidth={2.3} />
                  ) : isDown ? (
                    <TrendingDown color={deltaColor} size={11} strokeWidth={2.3} />
                  ) : null}
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    maxFontSizeMultiplier={1.35}
                    style={[styles.deltaText, { color: deltaColor }]}
                  >
                    {isUp ? `+${delta}%` : `${delta}%`}
                  </Text>
                </>
              ) : (
                <Text
                  maxFontSizeMultiplier={1.35}
                  style={[styles.deltaText, { color: colors.subtle }]}
                >
                  —
                </Text>
              )}
            </View>
          </BklitCard>
        )
      })}
    </View>
  )
})

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 8,
  },
  card: {
    flex: 1,
    minHeight: 88,
    padding: 12,
    gap: 4,
    justifyContent: 'space-between',
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  value: { height: 32, justifyContent: 'center' },
  label: { flexShrink: 1, fontSize: 12, fontWeight: '500', letterSpacing: -0.1 },
  deltaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    minHeight: 16,
  },
  deltaText: { flexShrink: 1, fontSize: 11, fontWeight: '600', fontVariant: ['tabular-nums'] },
})
