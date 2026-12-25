import { useQueries, useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'

import type { LinkSortBy, LinkStatus } from '#shared/types/link'
import { toast } from '#shared/utils/browser-toast'
import type { SidePanelLinkRecord } from '~/components/SidePanelLinkItem'
import {
  deleteLink,
  formatSinkError,
  getLinkCounters,
  listLinks,
  listTags,
  searchLinks,
} from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import { broadcastLinkMutated, type ExtensionMessage } from '~/lib/messages'
import type { InstanceProfile } from '~/lib/storage'

const QUERY_ROOTS = [
  'sp-links',
  'sp-search',
  'sp-tags',
  'sp-link-counters',
  'stats-counters',
  'stats-views',
] as const

const SEARCH_LIMIT = 50

function useDebouncedValue<T>(value: T, delayMs: number): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delayMs)
    return () => window.clearTimeout(id)
  }, [value, delayMs])
  return debounced
}

export function useSidePanelLinks(instance: InstanceProfile, t: Translator) {
  const queryClient = useQueryClient()
  const [searchText, setSearchText] = useState('')
  const debouncedSearch = useDebouncedValue(searchText.trim(), 250)
  const [status, setStatus] = useState<LinkStatus>('active')
  const [sort, setSort] = useState<LinkSortBy>('newest')
  const [tag, setTag] = useState('')

  const isSearching = debouncedSearch.length > 0

  const invalidateAll = useCallback(() => {
    for (const root of QUERY_ROOTS) {
      void queryClient.invalidateQueries({ queryKey: [root, instance.id] })
    }
  }, [instance.id, queryClient])

  useEffect(() => {
    const listener = (message: unknown) => {
      const payload = message as ExtensionMessage | undefined
      if (payload?.type === 'LINK_MUTATED' && payload.origin === instance.origin) {
        invalidateAll()
      }
    }
    browser.runtime.onMessage.addListener(listener)
    return () => browser.runtime.onMessage.removeListener(listener)
  }, [instance.origin, invalidateAll])

  const tagsQuery = useQuery({
    queryKey: ['sp-tags', instance.id],
    queryFn: ({ signal }) => listTags(instance, signal),
    staleTime: 60_000,
  })

  const listQuery = useInfiniteQuery({
    queryKey: ['sp-links', instance.id, status, sort, tag],
    enabled: !isSearching,
    initialPageParam: undefined as string | undefined,
    queryFn: ({ pageParam, signal }) =>
      listLinks(
        instance,
        { limit: 25, cursor: pageParam, sort, status, tag: tag || undefined },
        signal,
      ),
    getNextPageParam: (lastPage) =>
      !lastPage.list_complete && lastPage.cursor ? lastPage.cursor : undefined,
  })

  const searchQuery = useQuery({
    queryKey: ['sp-search', instance.id, debouncedSearch, status, tag],
    enabled: isSearching,
    queryFn: ({ signal }) =>
      searchLinks(
        instance,
        { q: debouncedSearch, status, tag: tag || undefined, limit: SEARCH_LIMIT },
        signal,
      ),
  })

  const items: SidePanelLinkRecord[] = useMemo(() => {
    if (isSearching) return searchQuery.data ?? []
    return listQuery.data?.pages.flatMap((page) => page.links) ?? []
  }, [isSearching, searchQuery.data, listQuery.data])

  // Cache counters by page so loading another page never refetches earlier batches.
  const pages: SidePanelLinkRecord[][] = isSearching
    ? [searchQuery.data ?? []]
    : (listQuery.data?.pages.map((page) => page.links) ?? [])
  const batches = pages
    .map((page) =>
      page
        .map((item) => item.id)
        .filter(Boolean)
        .join(','),
    )
    .filter(Boolean)
  const counters = useQueries({
    queries: batches.map((id) => ({
      queryKey: ['sp-link-counters', instance.id, id],
      queryFn: ({ signal }: { signal: AbortSignal }) => getLinkCounters(instance, { id }, signal),
      staleTime: 30_000,
    })),
  })
  const visitsById = new Map<string, number>()
  for (const query of counters) {
    for (const row of query.data ?? []) if (row.id) visitsById.set(row.id, row.visits)
  }

  const removeLink = useCallback(
    async (slug: string) => {
      try {
        await deleteLink(instance, slug)
        broadcastLinkMutated(instance.origin)
        toast.success(t('sidepanel.deleted', { slug }))
        invalidateAll()
      } catch (error) {
        toast.error(formatSinkError(error, t))
        throw error
      }
    },
    [instance, t, invalidateAll],
  )

  const dataUpdatedAt = isSearching ? searchQuery.dataUpdatedAt : listQuery.dataUpdatedAt

  return {
    searchText,
    setSearchText,
    status,
    setStatus,
    sort,
    setSort,
    tag,
    setTag,
    isSearching,
    items,
    visitsById,
    availableTags: tagsQuery.isPending ? undefined : (tagsQuery.data ?? []),
    dataUpdatedAt,
    isLoading: isSearching ? searchQuery.isPending : listQuery.isPending,
    error: isSearching ? searchQuery.error : listQuery.error,
    hasNextPage: !isSearching && Boolean(listQuery.hasNextPage),
    isFetchingNextPage: listQuery.isFetchingNextPage,
    fetchNextPage: listQuery.fetchNextPage,
    refresh: invalidateAll,
    removeLink,
  }
}
