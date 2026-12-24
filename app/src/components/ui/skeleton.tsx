import { useEffect } from 'react'
import { StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native'
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated'

import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

import { BklitCard, Hairline, SectionLabel } from './bklit-card'
import { GroupedListRow } from './grouped-list-row'

export function SkeletonBox({
  width,
  height,
  radius = 8,
  style,
}: {
  width: DimensionValue
  height: number
  radius?: number
  style?: StyleProp<ViewStyle>
}) {
  const { colors } = useAppTheme()
  const reducedMotion = useReducedMotion()
  const opacity = useSharedValue(0.65)

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 0.7
      return
    }
    opacity.value = withRepeat(
      withTiming(1, { duration: 900, easing: Easing.inOut(Easing.ease) }),
      -1,
      true,
    )
  }, [opacity, reducedMotion])

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
  }))

  return (
    <Animated.View
      style={[
        {
          width,
          height,
          borderRadius: radius,
          borderCurve: 'continuous',
          backgroundColor: colors.surfaceMuted,
        },
        animStyle,
        style,
      ]}
    />
  )
}

/** Layout-aligned skeleton matching GroupedListRow + LinkRow dimensions. */
export function LinksListSkeleton({ count = 6 }: { count?: number }) {
  return (
    <View>
      {Array.from({ length: count }).map((_, idx) => (
        <GroupedListRow key={idx} hairlineInset={68} isFirst={idx === 0} isLast={idx === count - 1}>
          <View style={styles.linkRow}>
            <SkeletonBox height={40} radius={11} width={40} />
            <View style={styles.linkBody}>
              <SkeletonBox height={14} radius={6} width={idx % 2 === 0 ? '46%' : '58%'} />
              <SkeletonBox height={12} radius={5} width={idx % 2 === 0 ? '76%' : '64%'} />
              <SkeletonBox height={12} radius={5} width="32%" />
            </View>
            <View style={styles.trailing}>
              <SkeletonBox height={24} radius={12} width={52} />
              <View style={styles.copySlot}>
                <SkeletonBox height={16} radius={4} width={16} />
              </View>
            </View>
          </View>
        </GroupedListRow>
      ))}
    </View>
  )
}

export function LinkDetailSkeleton({
  twoColumn = false,
  foldGap = 20,
}: {
  twoColumn?: boolean
  foldGap?: number
}) {
  const { t } = useI18n()
  const hero = (
    <BklitCard padded>
      <View style={styles.heroSkeleton}>
        <SkeletonBox height={56} radius={16} width={56} />
        <SkeletonBox height={20} radius={7} width="54%" style={styles.heroTitle} />
        <SkeletonBox height={14} radius={6} width="74%" />
        <View style={styles.heroBtnRow}>
          {[0, 1, 2, 3].map((i) => (
            <SkeletonBox key={i} height={56} radius={12} style={styles.flex1} width={0} />
          ))}
        </View>
      </View>
    </BklitCard>
  )
  const activity = (
    <BklitCard
      variant="chart"
      title={t('detail.activity_title')}
      note={t('detail.activity_note')}
      right={<SkeletonBox height={30} radius={15} width={96} />}
    >
      <View style={styles.activity}>
        <View style={[styles.rowBetween, styles.controls]}>
          <SkeletonBox height={40} width="40%" />
          <SkeletonBox height={28} width="36%" />
        </View>
        <View style={styles.plot}>
          <SkeletonBox height={164} radius={12} width="100%" />
        </View>
      </View>
    </BklitCard>
  )
  return (
    <View style={twoColumn && [styles.columns, { gap: foldGap }]}>
      <View style={[styles.details, twoColumn && styles.flex1]}>
        {hero}
        {!twoColumn && activity}
        <View>
          <SectionLabel>{t('detail.details')}</SectionLabel>
          <BklitCard>
            {[0, 1, 2].map((i) => (
              <View key={i}>
                <View style={styles.detailRow}>
                  <SkeletonBox height={14} radius={5} width={82} />
                  <SkeletonBox height={14} radius={5} width="45%" />
                </View>
                {i < 2 ? <Hairline /> : null}
              </View>
            ))}
          </BklitCard>
        </View>
      </View>
      {twoColumn && <View style={styles.flex1}>{activity}</View>}
    </View>
  )
}

export function AnalyticsSkeleton({ count, links = false }: { count: number; links?: boolean }) {
  return (
    <View style={links && styles.linkRanking}>
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={styles.metricRow}>
          <View style={styles.rowBetween}>
            <SkeletonBox height={14} radius={5} width={i % 2 ? '42%' : '34%'} />
            <SkeletonBox height={14} radius={5} width={72} />
          </View>
          <SkeletonBox height={8} radius={4} width="100%" />
        </View>
      ))}
    </View>
  )
}

const styles = StyleSheet.create({
  flex1: { flex: 1 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  linkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: BKLIT_SPACING.cardPad,
    paddingRight: 8,
    minHeight: 88,
  },
  linkBody: { flex: 1, gap: 10 },
  trailing: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  copySlot: { width: 40, alignItems: 'center' },
  columns: { flexDirection: 'row', alignItems: 'flex-start' },
  details: { gap: 16 },
  heroSkeleton: { alignItems: 'center', gap: 12 },
  heroTitle: { marginTop: 2 },
  heroBtnRow: { flexDirection: 'row', gap: 8, width: '100%', marginTop: 6 },
  activity: { paddingHorizontal: 8 },
  controls: { height: 52 },
  plot: { height: 184, justifyContent: 'center' },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: BKLIT_SPACING.cardPad,
    minHeight: 50,
  },
  linkRanking: { paddingRight: 44 },
  metricRow: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    height: 44,
    paddingTop: 7,
    gap: 7,
  },
})
