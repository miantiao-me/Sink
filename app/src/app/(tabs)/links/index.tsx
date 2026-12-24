import { router, Stack } from 'expo-router'
import { ArrowUpDown, Globe } from 'lucide-react-native'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  FlatList,
  type NativeSyntheticEvent,
  Platform,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native'

import { ClipboardBanner } from '@/components/links/clipboard-banner'
import { LinkActionsSheet, type LinkSheetAction } from '@/components/links/link-actions-sheet'
import { LinkRow } from '@/components/links/link-row'
import { LinksEmptyState } from '@/components/links/links-empty-state'
import { LinksFilterSheet } from '@/components/links/links-filter-sheet'
import { LinksAndroidHeaderActions, LinksIosHeader } from '@/components/links/links-header'
import { SplitDetailPane } from '@/components/links/split-detail-pane'
import { InstanceSwitcherSheet } from '@/components/session/instance-switcher-sheet'
import {
  ErrorBanner,
  FilterPill,
  GroupedListRow,
  SearchInput,
  SlidingSegmentedControl,
  showToast,
  type SegmentOption,
} from '@/components/ui'
import {
  getUserErrorMessage,
  type LinkSortOrder,
  type LinkStatusFilter,
  type SinkLink,
} from '@/lib/api/types'
import { copyAppText } from '@/lib/clipboard'
import { buildShortURL, displayShortURL, extractHost, filterLinksByQuery } from '@/lib/formatters'
import { useI18n } from '@/lib/i18n/provider'
import {
  confirmDeleteLink,
  openExternalUrl,
  openLinkEditor,
  shareShortUrl,
} from '@/lib/links/actions'
import { useLinkCounters, useLinksStore } from '@/lib/links/provider'
import { useClipboardUrl } from '@/lib/links/use-clipboard-url'
import { useRemoteLinkSearch } from '@/lib/links/use-remote-link-search'
import { useSession } from '@/lib/session/provider'
import { useAdaptiveLayout } from '@/lib/theme/layout'
import { useAppTheme } from '@/lib/theme/provider'
import { BKLIT_SPACING } from '@/lib/theme/tokens'

type ClipboardActionState = 'idle' | 'editing' | 'shortening'

export default function LinksScreen() {
  const { colors } = useAppTheme()
  const { t } = useI18n()
  const layout = useAdaptiveLayout()
  const { serverURL, serverDisplay, instanceConfig, instances, activeInstance, switchInstance } =
    useSession()
  const counters = useLinkCounters()
  const {
    pages,
    tags,
    knownDomains,
    scope,
    setSort,
    setTagFilter,
    setDomainFilter,
    ensureLoaded,
    refresh,
    loadMore,
    deleteLink,
    quickCreateLink,
  } = useLinksStore()

  const [filter, setFilter] = useState<LinkStatusFilter>('active')
  const [searchText, setSearchText] = useState('')
  const [searchRefreshNonce, setSearchRefreshNonce] = useState(0)
  const [clipboardAction, setClipboardAction] = useState<ClipboardActionState>('idle')
  const [actionLink, setActionLink] = useState<SinkLink | null>(null)
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null)
  const [filterSheetOpen, setFilterSheetOpen] = useState(false)
  const [instanceSheetOpen, setInstanceSheetOpen] = useState(false)

  // Reset transient screen state when switching instances.
  useEffect(() => {
    setSearchText('')
    setSelectedSlug(null)
    setActionLink(null)
  }, [activeInstance?.id])

  const openSwipeCloseRef = useRef<(() => void) | null>(null)
  const clipboardBlockedHosts = useMemo(() => {
    const hosts = [serverURL, serverDisplay, ...knownDomains]
    for (const inst of instances) {
      hosts.push(inst.serverURL, inst.serverDisplay)
    }
    return hosts
  }, [instances, knownDomains, serverDisplay, serverURL])
  const clipboard = useClipboardUrl(clipboardBlockedHosts)

  const closeOpenSwipe = useCallback(() => {
    openSwipeCloseRef.current?.()
    openSwipeCloseRef.current = null
  }, [])

  const handleSwipeOpen = useCallback((closeFn: () => void) => {
    if (openSwipeCloseRef.current && openSwipeCloseRef.current !== closeFn) {
      openSwipeCloseRef.current()
    }
    openSwipeCloseRef.current = closeFn
  }, [])

  useEffect(() => {
    const timer = setTimeout(() => {
      void ensureLoaded(filter)
    }, 90)
    return () => clearTimeout(timer)
  }, [ensureLoaded, filter, scope])

  const trimmedSearch = searchText.trim()
  const { state: remoteSearch, pruneSlug } = useRemoteLinkSearch({
    query: searchText,
    filter,
    refreshNonce: searchRefreshNonce,
    instanceKey: activeInstance?.id,
  })

  const page = pages[filter]
  const isSearchLoading =
    Boolean(trimmedSearch) &&
    (remoteSearch.status === 'idle' ||
      remoteSearch.query !== trimmedSearch ||
      remoteSearch.status === 'loading' ||
      (remoteSearch.status === 'refreshing' && !remoteSearch.results))

  const displayedLinks = useMemo(() => {
    if (!trimmedSearch) return page.links
    if (
      (remoteSearch.status === 'ready' || remoteSearch.status === 'refreshing') &&
      remoteSearch.query === trimmedSearch &&
      remoteSearch.results
    ) {
      return remoteSearch.results
    }
    return filterLinksByQuery(page.links, trimmedSearch)
  }, [page.links, remoteSearch, trimmedSearch])

  const filterOptions = useMemo<readonly SegmentOption<LinkStatusFilter>[]>(
    () => [
      { value: 'active', label: t('common.active') },
      { value: 'expired', label: t('common.expired') },
      { value: 'all', label: t('common.all') },
    ],
    [t],
  )

  const sortOptions = useMemo<readonly { value: LinkSortOrder; label: string }[]>(
    () => [
      { value: 'newest', label: t('links.sort.newest') },
      { value: 'oldest', label: t('links.sort.oldest') },
      { value: 'az', label: t('links.sort.az') },
      { value: 'za', label: t('links.sort.za') },
    ],
    [t],
  )

  const getShortURL = useCallback(
    (link: SinkLink) => buildShortURL(serverURL, link.slug, link.domain),
    [serverURL],
  )

  const copyLink = useCallback(
    async (link: SinkLink) => {
      await copyAppText(getShortURL(link))
      showToast(t('links.copied'))
    },
    [getShortURL, t],
  )

  const triggerDelete = useCallback(
    (link: SinkLink) => {
      if (instanceConfig?.previewMode) {
        showToast(t('links.preview_no_delete'), 'error')
        return
      }
      const slugKey = link.slug.trim().toLowerCase()
      confirmDeleteLink({
        link,
        serverDisplay,
        deleteLink,
        onSuccess: () => {
          pruneSlug(link.slug)
          setSelectedSlug((prev) => (prev?.trim().toLowerCase() === slugKey ? null : prev))
          showToast(t('links.deleted'))
        },
        onError: (msg) => showToast(msg || t('links.delete_failed'), 'error'),
      })
    },
    [deleteLink, instanceConfig?.previewMode, pruneSlug, serverDisplay, t],
  )

  const activeDetailLink = useMemo(() => {
    if (displayedLinks.length === 0) return null
    if (selectedSlug) {
      const matched = displayedLinks.find((l) => l.slug === selectedSlug)
      if (matched) return matched
    }
    return displayedLinks[0]
  }, [displayedLinks, selectedSlug])

  const handleRowPress = useCallback(
    (link: SinkLink) => {
      closeOpenSwipe()
      setSelectedSlug(link.slug)
      if (layout.isRegularWidth) return
      router.push({
        pathname: '/(tabs)/links/[id]',
        params: { id: link.id, slug: link.slug },
      })
    },
    [closeOpenSwipe, layout.isRegularWidth],
  )

  const handleRowLongPress = useCallback(
    (link: SinkLink) => {
      closeOpenSwipe()
      setActionLink(link)
    },
    [closeOpenSwipe],
  )

  const handleRowEdit = useCallback(
    (link: SinkLink) => {
      if (instanceConfig?.previewMode) {
        showToast(t('links.preview_no_edit'), 'error')
        return
      }
      openLinkEditor({ id: link.id, slug: link.slug })
    },
    [instanceConfig?.previewMode, t],
  )

  const handleSearchCancel = useCallback(() => {
    setSearchText('')
  }, [])

  const handleSearchChange = useCallback((e: NativeSyntheticEvent<{ text: string }>) => {
    setSearchText(e.nativeEvent.text)
  }, [])

  const handleCreateLink = useCallback(() => {
    openLinkEditor()
  }, [])

  const handleAddInstance = useCallback(() => {
    router.push('/add-instance')
  }, [])

  const handleSheetAction = useCallback(
    async (action: LinkSheetAction, link: SinkLink) => {
      const short = getShortURL(link)
      switch (action) {
        case 'copy':
          await copyLink(link)
          break
        case 'share':
          await shareShortUrl(short)
          break
        case 'open':
          await openExternalUrl(link.url)
          break
        case 'qr':
          router.push({
            pathname: '/qr-code',
            params: { shortURL: short, slug: link.slug },
          })
          break
        case 'edit':
          handleRowEdit(link)
          break
        case 'stats':
          router.navigate({
            pathname: '/(tabs)/analytics',
            params: { slug: link.slug },
          })
          break
        case 'delete':
          triggerDelete(link)
          break
      }
    },
    [copyLink, getShortURL, handleRowEdit, triggerDelete],
  )

  const handleClipboardEdit = async () => {
    if (clipboardAction !== 'idle') return
    setClipboardAction('editing')
    try {
      const res = await clipboard.consumeUrl()
      if (res.kind === 'invalid') {
        showToast(t('links.clipboard_no_url'), 'error')
      } else if (res.kind === 'alreadyShort') {
        showToast(t('links.clipboard_already_short'))
      } else {
        openLinkEditor({ prefillUrl: res.url })
      }
    } finally {
      setClipboardAction('idle')
    }
  }

  const handleClipboardQuickShorten = async () => {
    if (clipboardAction !== 'idle') return
    setClipboardAction('shortening')
    try {
      const res = await clipboard.consumeUrl()
      if (res.kind === 'invalid') {
        showToast(t('links.clipboard_no_url'), 'error')
        return
      }
      if (res.kind === 'alreadyShort') {
        showToast(t('links.clipboard_already_short'))
        return
      }
      const created = await quickCreateLink(res.url)
      const short = buildShortURL(serverURL, created.slug, created.domain)
      showToast(t('links.copied_url', { url: displayShortURL(short) }))
    } catch (err) {
      showToast(getUserErrorMessage(err, t('links.clipboard_shorten_failed')), 'error')
    } finally {
      setClipboardAction('idle')
    }
  }

  const baseHost = serverURL ? extractHost(serverURL).toLowerCase() : ''
  const showMultipleDomains =
    knownDomains.some((d) => d.toLowerCase() !== baseHost) || knownDomains.length > 1
  const hasUserFilters = scope.sort !== 'newest' || Boolean(scope.tag) || Boolean(scope.domain)
  const activeSortLabel =
    sortOptions.find((o) => o.value === scope.sort)?.label ?? t('links.sort.newest')
  const searchPlaceholder = serverDisplay
    ? t('links.search_instance', { host: serverDisplay })
    : t('links.search_placeholder')

  const androidScreenOptions = useMemo(
    () => ({
      headerRight: () => (
        <LinksAndroidHeaderActions
          hasUserFilters={hasUserFilters}
          onCreateLink={handleCreateLink}
          onOpenFilters={() => setFilterSheetOpen(true)}
          onOpenInstances={() => setInstanceSheetOpen(true)}
          showInstanceSwitcher={instances.length > 1}
        />
      ),
    }),
    [handleCreateLink, hasUserFilters, instances.length],
  )

  const renderEmpty = useCallback(
    () => (
      <LinksEmptyState
        displayedCount={displayedLinks.length}
        filter={filter}
        onClearFilters={() => {
          setTagFilter(undefined)
          setDomainFilter(undefined)
        }}
        onClearSearch={() => setSearchText('')}
        onRetry={() => {
          void refresh(filter)
        }}
        page={page}
        scope={scope}
        searchLoading={isSearchLoading}
        serverURL={serverURL}
        trimmedSearch={trimmedSearch}
      />
    ),
    [
      displayedLinks.length,
      filter,
      isSearchLoading,
      page,
      refresh,
      scope,
      serverURL,
      setDomainFilter,
      setTagFilter,
      trimmedSearch,
    ],
  )

  // Memoize ListHeaderComponent so async counter arrivals never recreate header views.
  const listHeader = useMemo(
    () => (
      <View style={styles.listHeader}>
        {Platform.OS === 'android' ? (
          <SearchInput
            onChangeText={setSearchText}
            placeholder={searchPlaceholder}
            value={searchText}
          />
        ) : null}

        <SlidingSegmentedControl
          onChange={(next) => {
            closeOpenSwipe()
            setFilter(next)
          }}
          options={filterOptions}
          value={filter}
        />

        {/* Only render active filter chips when explicitly chosen by the user (zero initial jitter). */}
        {hasUserFilters ? (
          <ScrollView
            contentContainerStyle={styles.chipsRow}
            horizontal
            showsHorizontalScrollIndicator={false}
          >
            {scope.sort !== 'newest' ? (
              <FilterPill
                active
                icon={<ArrowUpDown color={colors.primaryFg} size={12} strokeWidth={2.2} />}
                label={activeSortLabel}
                onPress={() => setSort('newest')}
                removable
              />
            ) : null}

            {scope.domain ? (
              <FilterPill
                active
                icon={<Globe color={colors.primaryFg} size={12} strokeWidth={2} />}
                label={scope.domain}
                mono
                onPress={() => setDomainFilter(undefined)}
                removable
              />
            ) : null}

            {scope.tag ? (
              <FilterPill
                active
                label={`#${scope.tag}`}
                onPress={() => setTagFilter(undefined)}
                removable
              />
            ) : null}
          </ScrollView>
        ) : null}

        {page.error && (page.links.length > 0 || page.phase === 'storageNotReady') ? (
          <ErrorBanner message={page.error} onRetry={() => refresh(filter)} />
        ) : null}
      </View>
    ),
    [
      activeSortLabel,
      closeOpenSwipe,
      colors.primaryFg,
      filter,
      filterOptions,
      hasUserFilters,
      page.error,
      page.links.length,
      page.phase,
      refresh,
      scope.domain,
      scope.sort,
      scope.tag,
      searchPlaceholder,
      searchText,
      setDomainFilter,
      setSort,
      setTagFilter,
    ],
  )

  const renderItem = useCallback(
    ({ item, index }: { item: SinkLink; index: number }) => (
      <GroupedListRow
        hairlineInset={68}
        isFirst={index === 0}
        isLast={index === displayedLinks.length - 1}
      >
        <LinkRow
          counter={counters[item.id]}
          link={item}
          onDelete={triggerDelete}
          onEdit={handleRowEdit}
          onLongPress={handleRowLongPress}
          onPress={handleRowPress}
          onQuickCopy={copyLink}
          onSwipeOpen={handleSwipeOpen}
          selected={layout.isRegularWidth && activeDetailLink?.slug === item.slug}
          shortURL={getShortURL(item)}
          showDomainPrefix={showMultipleDomains}
        />
      </GroupedListRow>
    ),
    [
      activeDetailLink?.slug,
      copyLink,
      counters,
      displayedLinks.length,
      getShortURL,
      handleRowEdit,
      handleRowLongPress,
      handleRowPress,
      handleSwipeOpen,
      layout.isRegularWidth,
      showMultipleDomains,
      triggerDelete,
    ],
  )

  const linksFlatList = (
    <FlatList
      contentContainerStyle={[
        styles.listContent,
        {
          paddingLeft: layout.paddingLeft,
          paddingRight: layout.isRegularWidth ? 0 : layout.paddingRight,
        },
        clipboard.offer.status === 'available' && styles.listContentWithFloat,
      ]}
      contentInsetAdjustmentBehavior="automatic"
      data={displayedLinks}
      initialNumToRender={12}
      keyboardDismissMode="on-drag"
      keyExtractor={(item) => item.id}
      ListEmptyComponent={renderEmpty}
      ListFooterComponent={
        page.activity === 'loadingMore' && !trimmedSearch ? (
          <View style={styles.footerLoader}>
            <ActivityIndicator color={colors.muted} size="small" />
          </View>
        ) : undefined
      }
      ListHeaderComponent={listHeader}
      maxToRenderPerBatch={10}
      onEndReached={() => {
        if (!trimmedSearch) void loadMore(filter)
      }}
      onEndReachedThreshold={0.35}
      onScrollBeginDrag={closeOpenSwipe}
      refreshControl={
        <RefreshControl
          onRefresh={() => {
            closeOpenSwipe()
            if (trimmedSearch) {
              setSearchRefreshNonce((n) => n + 1)
            } else {
              void refresh(filter)
            }
          }}
          refreshing={
            trimmedSearch ? remoteSearch.status === 'refreshing' : page.activity === 'refreshing'
          }
          tintColor={colors.muted}
        />
      }
      removeClippedSubviews={Platform.OS === 'android'}
      renderItem={renderItem}
      showsVerticalScrollIndicator={false}
      style={[styles.list, { backgroundColor: colors.bg }]}
      updateCellsBatchingPeriod={30}
      windowSize={7}
    />
  )

  return (
    <>
      {Platform.OS === 'ios' ? (
        <LinksIosHeader
          activeInstanceId={activeInstance?.id}
          domain={scope.domain}
          hasUserFilters={hasUserFilters}
          instances={instances}
          knownDomains={knownDomains}
          onAddInstance={handleAddInstance}
          onCreateLink={handleCreateLink}
          onSearchCancel={handleSearchCancel}
          onSearchChange={handleSearchChange}
          onSelectDomain={setDomainFilter}
          onSelectSort={setSort}
          onSelectTag={setTagFilter}
          onSwitchInstance={switchInstance}
          searchPlaceholder={searchPlaceholder}
          showMultipleDomains={showMultipleDomains}
          sort={scope.sort}
          sortOptions={sortOptions}
          tag={scope.tag}
          tags={tags}
        />
      ) : (
        <>
          <Stack.Title large>{t('links.title')}</Stack.Title>
          <Stack.Screen options={androidScreenOptions} />
        </>
      )}

      {/* Keep FlatList as direct first child on compact screens so iOS UIKit binds
          the scroll view cleanly; expand to symmetric 2-column master-detail on
          regular width (iPhone Duo inner / iPad) with a fold-clear center gutter. */}
      {layout.isRegularWidth ? (
        <View style={[styles.splitContainer, { backgroundColor: colors.bg }]}>
          <View style={styles.splitPrimary}>{linksFlatList}</View>
          <View style={[styles.splitGutter, { width: layout.foldGap }]}>
            <View style={[styles.splitDivider, { backgroundColor: colors.border }]} />
          </View>
          <SplitDetailPane
            link={activeDetailLink}
            onCleared={() => setSelectedSlug(null)}
            paddingRight={layout.paddingRight}
          />
        </View>
      ) : (
        linksFlatList
      )}

      {clipboard.offer.status === 'available' ? (
        <ClipboardBanner
          onDismiss={clipboard.dismiss}
          onEdit={handleClipboardEdit}
          onQuickShorten={handleClipboardQuickShorten}
          quickBusy={clipboardAction === 'shortening'}
          url={clipboard.offer.previewUrl}
        />
      ) : null}

      <LinkActionsSheet
        link={actionLink}
        onClose={() => setActionLink(null)}
        onSelect={handleSheetAction}
        shortURL={actionLink ? getShortURL(actionLink) : ''}
      />

      <LinksFilterSheet
        knownDomains={knownDomains}
        onClose={() => setFilterSheetOpen(false)}
        onSelectDomain={setDomainFilter}
        onSelectSort={setSort}
        onSelectTag={setTagFilter}
        scope={scope}
        showMultipleDomains={showMultipleDomains}
        sortOptions={sortOptions}
        tags={tags}
        visible={filterSheetOpen}
      />

      <InstanceSwitcherSheet
        onAddInstance={handleAddInstance}
        onClose={() => setInstanceSheetOpen(false)}
        visible={instanceSheetOpen}
      />
    </>
  )
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  splitContainer: {
    flex: 1,
    flexDirection: 'row',
  },
  splitPrimary: {
    flex: 1,
  },
  splitGutter: {
    alignItems: 'center',
  },
  splitDivider: {
    width: StyleSheet.hairlineWidth,
    flex: 1,
  },
  listHeader: {
    gap: 12,
    paddingTop: 8,
    paddingBottom: 12,
  },
  chipsRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  listContent: {
    paddingBottom: BKLIT_SPACING.screen,
    flexGrow: 1,
  },
  listContentWithFloat: {
    paddingBottom: 96,
  },
  footerLoader: {
    paddingVertical: 20,
    alignItems: 'center',
  },
})
