import { Clock, Link2, Search, Server, WifiOff } from 'lucide-react-native'

import { EmptyState, LinksListSkeleton } from '@/components/ui'
import type { LinkStatusFilter } from '@/lib/api/types'
import { useI18n } from '@/lib/i18n/provider'
import { openExternalUrl, openLinkEditor } from '@/lib/links/actions'
import type { FilterPageState, LinksQueryScope } from '@/lib/links/store-reducers'
import { useAppTheme } from '@/lib/theme/provider'

interface LinksEmptyStateProps {
  page: FilterPageState
  filter: LinkStatusFilter
  scope: LinksQueryScope
  trimmedSearch: string
  searchLoading: boolean
  displayedCount: number
  serverURL: string
  onRetry: () => void
  onClearSearch: () => void
  onClearFilters: () => void
}

export function LinksEmptyState({
  page,
  filter,
  scope,
  trimmedSearch,
  searchLoading,
  displayedCount,
  serverURL,
  onRetry,
  onClearSearch,
  onClearFilters,
}: LinksEmptyStateProps) {
  const { colors } = useAppTheme()
  const { t } = useI18n()

  if (page.status === 'storageNotReady') {
    return (
      <EmptyState
        actionLabel={t('links.migration_action')}
        description={t('links.migration_desc')}
        icon={<Server color={colors.muted} size={22} strokeWidth={1.8} />}
        onAction={() => {
          if (serverURL) {
            void openExternalUrl(`${serverURL.replace(/\/+$/, '')}/dashboard/links`)
          }
        }}
        title={t('links.migration_title')}
      />
    )
  }

  if (
    ((page.status === 'idle' || page.status === 'loading') && !trimmedSearch) ||
    (trimmedSearch && searchLoading && displayedCount === 0)
  ) {
    return <LinksListSkeleton />
  }

  if (page.error && page.links.length === 0 && !trimmedSearch) {
    return (
      <EmptyState
        actionLabel={t('common.retry')}
        description={page.error}
        icon={<WifiOff color={colors.muted} size={22} strokeWidth={1.8} />}
        onAction={onRetry}
        title={t('links.load_error_title')}
      />
    )
  }

  if (trimmedSearch.length > 0) {
    return (
      <EmptyState
        actionLabel={t('common.clear_search')}
        description={t('links.no_results_desc', { query: trimmedSearch })}
        icon={<Search color={colors.muted} size={22} strokeWidth={1.8} />}
        onAction={onClearSearch}
        title={t('links.no_results_title')}
      />
    )
  }

  if (scope.tag || scope.domain) {
    return (
      <EmptyState
        actionLabel={t('links.clear_filters')}
        description={t('links.no_matching_desc')}
        icon={<Link2 color={colors.muted} size={22} strokeWidth={1.8} />}
        onAction={onClearFilters}
        title={t('links.no_matching_title')}
      />
    )
  }

  if (filter === 'expired') {
    return (
      <EmptyState
        description={t('links.no_expired_desc')}
        icon={<Clock color={colors.muted} size={22} strokeWidth={1.8} />}
        title={t('links.no_expired_title')}
      />
    )
  }

  return (
    <EmptyState
      actionLabel={t('links.create_link')}
      description={t('links.no_links_desc')}
      icon={<Link2 color={colors.muted} size={22} strokeWidth={1.8} />}
      onAction={() => openLinkEditor()}
      title={filter === 'active' ? t('links.no_active_title') : t('links.no_links_title')}
    />
  )
}
