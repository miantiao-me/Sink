import { Stack } from 'expo-router'
import { Plus, Server, SlidersHorizontal } from 'lucide-react-native'
import { memo } from 'react'
import { type NativeSyntheticEvent, StyleSheet, View } from 'react-native'

import { IconButton } from '@/components/ui'
import type { LinkSortOrder, SavedInstance, TagSummary } from '@/lib/api/types'
import { getInstanceTitle } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import { useAppTheme } from '@/lib/theme/provider'

interface LinksIosHeaderProps {
  searchPlaceholder: string
  onSearchCancel: () => void
  onSearchChange: (e: NativeSyntheticEvent<{ text: string }>) => void
  instances: readonly SavedInstance[]
  activeInstanceId?: string
  onSwitchInstance: (id: string) => void
  onAddInstance: () => void
  onCreateLink: () => void
  hasUserFilters: boolean
  sort: LinkSortOrder
  tag?: string
  domain?: string
  tags: readonly TagSummary[]
  knownDomains: readonly string[]
  showMultipleDomains: boolean
  sortOptions: readonly { value: LinkSortOrder; label: string }[]
  onSelectSort: (sort: LinkSortOrder) => void
  onSelectTag: (tag?: string) => void
  onSelectDomain: (domain?: string) => void
}

/**
 * Isolated & memoized iOS navigation header config.
 * Keeps `Stack.Title`, `Stack.SearchBar`, and `Stack.Toolbar` from re-registering
 * native navigation items mid-scroll when pagination or async counters re-render
 * the list screen.
 */
export const LinksIosHeader = memo(function LinksIosHeader({
  searchPlaceholder,
  onSearchCancel,
  onSearchChange,
  instances,
  activeInstanceId,
  onSwitchInstance,
  onAddInstance,
  onCreateLink,
  hasUserFilters,
  sort,
  tag,
  domain,
  tags,
  knownDomains,
  showMultipleDomains,
  sortOptions,
  onSelectSort,
  onSelectTag,
  onSelectDomain,
}: LinksIosHeaderProps) {
  const { t } = useI18n()

  return (
    <>
      <Stack.Title large>{t('links.title')}</Stack.Title>

      <Stack.SearchBar
        autoCapitalize="none"
        hideWhenScrolling={false}
        obscureBackground={false}
        onCancelButtonPress={onSearchCancel}
        onChangeText={onSearchChange}
        placeholder={searchPlaceholder}
      />

      {instances.length > 1 ? (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Menu icon="server.rack" title={t('settings.instances')}>
            {instances.map((inst) => (
              <Stack.Toolbar.MenuAction
                isOn={inst.id === activeInstanceId}
                key={inst.id}
                onPress={() => {
                  if (inst.id !== activeInstanceId) {
                    onSwitchInstance(inst.id)
                  }
                }}
              >
                {getInstanceTitle(inst)}
              </Stack.Toolbar.MenuAction>
            ))}
            <Stack.Toolbar.MenuAction icon="plus" onPress={onAddInstance}>
              {t('settings.add_instance')}
            </Stack.Toolbar.MenuAction>
          </Stack.Toolbar.Menu>
        </Stack.Toolbar>
      ) : null}

      <Stack.Toolbar placement="right">
        <Stack.Toolbar.Menu
          icon={
            hasUserFilters
              ? 'line.3.horizontal.decrease.circle.fill'
              : 'line.3.horizontal.decrease.circle'
          }
          title={t('links.sort_and_filter')}
        >
          <Stack.Toolbar.Menu inline title={t('links.sort_label')}>
            {sortOptions.map((opt) => (
              <Stack.Toolbar.MenuAction
                isOn={sort === opt.value}
                key={opt.value}
                onPress={() => onSelectSort(opt.value)}
              >
                {opt.label}
              </Stack.Toolbar.MenuAction>
            ))}
          </Stack.Toolbar.Menu>

          {tags.length > 0 ? (
            <Stack.Toolbar.Menu icon="number" title={t('links.filter_by_tag')}>
              <Stack.Toolbar.MenuAction isOn={!tag} onPress={() => onSelectTag(undefined)}>
                {t('links.all_tags')}
              </Stack.Toolbar.MenuAction>
              {tags.slice(0, 15).map((tagItem) => (
                <Stack.Toolbar.MenuAction
                  isOn={tag === tagItem.name}
                  key={tagItem.name}
                  onPress={() => onSelectTag(tag === tagItem.name ? undefined : tagItem.name)}
                >
                  {`#${tagItem.name} (${tagItem.count})`}
                </Stack.Toolbar.MenuAction>
              ))}
            </Stack.Toolbar.Menu>
          ) : null}

          {showMultipleDomains ? (
            <Stack.Toolbar.Menu icon="globe" title={t('links.filter_by_domain')}>
              <Stack.Toolbar.MenuAction isOn={!domain} onPress={() => onSelectDomain(undefined)}>
                {t('links.all_domains')}
              </Stack.Toolbar.MenuAction>
              {knownDomains.map((dom) => (
                <Stack.Toolbar.MenuAction
                  isOn={domain === dom}
                  key={dom}
                  onPress={() => onSelectDomain(domain === dom ? undefined : dom)}
                >
                  {dom}
                </Stack.Toolbar.MenuAction>
              ))}
            </Stack.Toolbar.Menu>
          ) : null}
        </Stack.Toolbar.Menu>

        <Stack.Toolbar.Button
          accessibilityLabel={t('links.new_link')}
          icon="plus"
          onPress={onCreateLink}
          variant="prominent"
        >
          {t('links.new_link')}
        </Stack.Toolbar.Button>
      </Stack.Toolbar>
    </>
  )
})

interface LinksAndroidHeaderActionsProps {
  showInstanceSwitcher: boolean
  hasUserFilters: boolean
  onOpenInstances: () => void
  onOpenFilters: () => void
  onCreateLink: () => void
}

export function LinksAndroidHeaderActions({
  showInstanceSwitcher,
  hasUserFilters,
  onOpenInstances,
  onOpenFilters,
  onCreateLink,
}: LinksAndroidHeaderActionsProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()

  return (
    <View style={styles.androidHeaderActions}>
      {showInstanceSwitcher ? (
        <IconButton
          accessibilityLabel={t('links.switch_instance')}
          onPress={onOpenInstances}
          size={36}
          variant="ghost"
        >
          <Server color={colors.fg} size={18} strokeWidth={2} />
        </IconButton>
      ) : null}
      <IconButton
        accessibilityLabel={t('links.a11y_sort_filter')}
        onPress={onOpenFilters}
        size={36}
        variant={hasUserFilters ? 'primary' : 'ghost'}
      >
        <SlidersHorizontal
          color={hasUserFilters ? colors.primaryFg : colors.fg}
          size={17}
          strokeWidth={2}
        />
      </IconButton>
      <IconButton
        accessibilityLabel={t('links.new_link')}
        onPress={onCreateLink}
        size={36}
        variant="primary"
      >
        <Plus color={colors.primaryFg} size={18} strokeWidth={2.4} />
      </IconButton>
    </View>
  )
}

const styles = StyleSheet.create({
  androidHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
})
