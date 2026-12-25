import { Check, Globe, Hash } from 'lucide-react-native'
import { ScrollView, StyleSheet, Text, View } from 'react-native'

import { ActionRow, BottomSheet, FilterPill, Hairline } from '@/components/ui'
import type { LinkSortOrder, TagSummary } from '@/lib/api/types'
import { useI18n } from '@/lib/i18n/provider'
import type { LinksQueryScope } from '@/lib/links/store-reducers'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

interface LinksFilterSheetProps {
  visible: boolean
  onClose: () => void
  scope: LinksQueryScope
  sortOptions: readonly { value: LinkSortOrder; label: string }[]
  tags: readonly TagSummary[]
  knownDomains: readonly string[]
  showMultipleDomains: boolean
  onSelectSort: (sort: LinkSortOrder) => void
  onSelectTag: (tag?: string) => void
  onSelectDomain: (domain?: string) => void
}

export function LinksFilterSheet({
  visible,
  onClose,
  scope,
  sortOptions,
  tags,
  knownDomains,
  showMultipleDomains,
  onSelectSort,
  onSelectTag,
  onSelectDomain,
}: LinksFilterSheetProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()

  return (
    <BottomSheet onClose={onClose} title={t('links.sort_and_filter')} visible={visible}>
      <View style={styles.sheetSection}>
        <Text style={[styles.sheetSubhead, { color: colors.muted }]}>
          {t('links.sort_order').toUpperCase()}
        </Text>
      </View>
      {sortOptions.map((opt, idx) => (
        <View key={opt.value}>
          <ActionRow
            onPress={() => {
              onSelectSort(opt.value)
              onClose()
            }}
            title={opt.label}
            trailing={
              scope.sort === opt.value ? (
                <Check color={colors.fg} size={16} strokeWidth={2.4} />
              ) : null
            }
          />
          {idx < sortOptions.length - 1 ? <Hairline /> : null}
        </View>
      ))}

      {tags.length > 0 ? (
        <>
          <Hairline insetLeft={0} />
          <View style={styles.sheetSection}>
            <View style={styles.sheetSubheadRow}>
              <Hash color={colors.muted} size={12} strokeWidth={2.2} />
              <Text style={[styles.sheetSubhead, { color: colors.muted }]}>
                {t('links.filter_by_tag').toUpperCase()}
              </Text>
            </View>
            <ScrollView
              contentContainerStyle={styles.sheetChips}
              horizontal
              showsHorizontalScrollIndicator={false}
            >
              <FilterPill
                active={!scope.tag}
                label={t('common.all')}
                onPress={() => {
                  onSelectTag(undefined)
                  onClose()
                }}
              />
              {tags.slice(0, 15).map((tagItem) => (
                <FilterPill
                  active={scope.tag === tagItem.name}
                  count={tagItem.count}
                  key={tagItem.name}
                  label={`#${tagItem.name}`}
                  onPress={() => {
                    onSelectTag(scope.tag === tagItem.name ? undefined : tagItem.name)
                    onClose()
                  }}
                />
              ))}
            </ScrollView>
          </View>
        </>
      ) : null}

      {showMultipleDomains ? (
        <>
          <Hairline insetLeft={0} />
          <View style={styles.sheetSection}>
            <View style={styles.sheetSubheadRow}>
              <Globe color={colors.muted} size={12} strokeWidth={2.2} />
              <Text style={[styles.sheetSubhead, { color: colors.muted }]}>
                {t('links.filter_by_domain').toUpperCase()}
              </Text>
            </View>
            <ScrollView
              contentContainerStyle={styles.sheetChips}
              horizontal
              showsHorizontalScrollIndicator={false}
            >
              <FilterPill
                active={!scope.domain}
                label={t('common.all')}
                onPress={() => {
                  onSelectDomain(undefined)
                  onClose()
                }}
              />
              {knownDomains.map((dom) => (
                <FilterPill
                  active={scope.domain === dom}
                  key={dom}
                  label={dom}
                  mono
                  onPress={() => {
                    onSelectDomain(scope.domain === dom ? undefined : dom)
                    onClose()
                  }}
                />
              ))}
            </ScrollView>
          </View>
        </>
      ) : null}
    </BottomSheet>
  )
}

const styles = StyleSheet.create({
  sheetSection: {
    paddingHorizontal: BKLIT_SPACING.cardPad,
    paddingTop: 12,
    paddingBottom: 8,
    gap: 10,
  },
  sheetSubheadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sheetSubhead: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.4,
  },
  sheetChips: {
    flexDirection: 'row',
    gap: 8,
    paddingBottom: 4,
  },
})
