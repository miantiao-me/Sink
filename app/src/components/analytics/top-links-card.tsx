import * as Haptics from 'expo-haptics'
import { ArrowUpRight, ChevronDown, ChevronUp } from 'lucide-react-native'
import { memo, useMemo, useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { AnalyticsSkeleton, BklitCard, Hairline, MONO_FONT, SkeletonBox } from '@/components/ui'
import type { DimensionLoadState } from '@/lib/analytics/use-analytics'
import { formatCompactNumber, formatVisitShare } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

import { RankingRows } from './ranking-chart'

interface TopLinksCardProps {
  state: DimensionLoadState
  onRetry: () => void
  onFilterSlug: (slug: string) => void
  onOpenLinkDetail: (slug: string) => void
}

export const TopLinksCard = memo(function TopLinksCard({
  state,
  onRetry,
  onFilterSlug,
  onOpenLinkDetail,
}: TopLinksCardProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const [expanded, setExpanded] = useState(false)

  const rows = state.status === 'ready' ? state.rows : undefined
  const rankedRows = useMemo(() => rows?.slice(0, 10) ?? [], [rows])
  const visibleRows = expanded ? rankedRows : rankedRows.slice(0, 5)

  const totalCount = rows?.reduce((sum, r) => sum + r.count, 0) ?? 0

  return (
    <BklitCard note={t('analytics.top_links.note')} title={t('analytics.top_links.title')}>
      {state.status === 'error' ? (
        <Pressable accessibilityRole="button" style={styles.message} onPress={onRetry}>
          <Text style={{ color: colors.muted }}>
            {t('detail.tap_to_retry', { message: state.message })}
          </Text>
        </Pressable>
      ) : rows?.length === 0 ? (
        <View style={styles.message}>
          <Text style={{ color: colors.muted }}>{t('analytics.dimension.no_data')}</Text>
        </View>
      ) : (
        <View style={styles.body}>
          {!rows ? <AnalyticsSkeleton count={5} links /> : null}
          {rows && (
            <RankingRows rows={rankedRows} visibleCount={visibleRows.length} links>
              {visibleRows.map((row, idx) => {
                const cleanSlug = row.name.replace(/^\/+/, '')
                const pct = formatVisitShare(row.count, totalCount)

                return (
                  <View key={`${cleanSlug}-${idx}`}>
                    <View style={styles.rowWrap}>
                      <Pressable
                        onPress={() => {
                          Haptics.selectionAsync().catch(() => {})
                          onFilterSlug(cleanSlug)
                        }}
                        style={({ pressed }) => [
                          styles.rowMain,
                          {
                            backgroundColor: pressed ? colors.surfacePressed : 'transparent',
                          },
                        ]}
                      >
                        <View style={styles.rowTop}>
                          <Text
                            ellipsizeMode="middle"
                            numberOfLines={1}
                            style={[styles.slug, { color: colors.fg }]}
                          >
                            /{cleanSlug}
                          </Text>
                          <View style={styles.countGroup}>
                            <Text style={[styles.count, { color: colors.fg }]}>
                              {formatCompactNumber(row.count)}
                            </Text>
                            <Text style={[styles.pct, { color: colors.subtle }]}>{pct}</Text>
                          </View>
                        </View>
                      </Pressable>

                      <Pressable
                        accessibilityLabel={t('analytics.top_links.open_a11y', {
                          slug: cleanSlug,
                        })}
                        hitSlop={6}
                        onPress={() => onOpenLinkDetail(cleanSlug)}
                        style={({ pressed }) => [
                          styles.openBtn,
                          {
                            backgroundColor: pressed ? colors.surfaceMuted : 'transparent',
                          },
                        ]}
                      >
                        <ArrowUpRight color={colors.muted} size={16} strokeWidth={2} />
                      </Pressable>
                    </View>
                  </View>
                )
              })}
            </RankingRows>
          )}

          {!rows ? (
            <>
              <Hairline insetLeft={0} />
              <View style={styles.expandBtn}>
                <SkeletonBox width={96} height={14} />
              </View>
            </>
          ) : rows.length > 5 ? (
            <>
              <Hairline insetLeft={0} />
              <Pressable
                onPress={() => {
                  Haptics.selectionAsync().catch(() => {})
                  setExpanded((v) => !v)
                }}
                style={({ pressed }) => [
                  styles.expandBtn,
                  {
                    backgroundColor: pressed ? colors.surfacePressed : 'transparent',
                  },
                ]}
              >
                <Text style={[styles.expandLabel, { color: colors.muted }]}>
                  {expanded
                    ? t('analytics.top_links.show_top5')
                    : t('analytics.top_links.show_top_n', {
                        count: Math.min(rows.length, 10),
                      })}
                </Text>
                {expanded ? (
                  <ChevronUp color={colors.muted} size={14} strokeWidth={2.2} />
                ) : (
                  <ChevronDown color={colors.muted} size={14} strokeWidth={2.2} />
                )}
              </Pressable>
            </>
          ) : null}
        </View>
      )}
    </BklitCard>
  )
})

const styles = StyleSheet.create({
  message: {
    minHeight: 160,
    paddingHorizontal: BKLIT_SPACING.cardPad,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { paddingBottom: 4 },
  rowWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingRight: 8,
  },
  rowMain: {
    flex: 1,
    paddingLeft: BKLIT_SPACING.cardPad,
    paddingRight: BKLIT_SPACING.cardPad,
    paddingBottom: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
  rowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    minHeight: 20,
  },
  slug: {
    fontFamily: MONO_FONT,
    fontSize: 14,
    fontWeight: '600',
    flex: 1,
  },
  countGroup: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  pct: { minWidth: 46, textAlign: 'right', fontSize: 11, fontVariant: ['tabular-nums'] },
  count: {
    fontSize: 14,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    minWidth: 36,
    textAlign: 'right',
  },
  openBtn: {
    width: 36,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  expandBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 44,
  },
  expandLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
})
