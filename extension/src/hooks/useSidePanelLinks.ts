import { useInfiniteQuery, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { toast } from 'sonner'

import type { LinkSortBy, LinkStatus } from '#shared/types/link'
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

const COUNTERS_BATCH_SIZE = 50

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
        { q: debouncedSearch, status, tag: tag || undefined, limit: 50 },
        signal,
      ),
  })

  const items: SidePanelLinkRecord[] = useMemo(() => {
    if (isSearching) return searchQuery.data ?? []
    return listQuery.data?.pages.flatMap((page) => page.links) ?? []
  }, [isSearching, searchQuery.data, listQuery.data])

  const linkIds = useMemo(
    () => items.map((item) => item.id).filter((id): id is string => Boolean(id)),
    [items],
  )

  const batchCountersQuery = useQuery({
    queryKey: ['sp-link-counters', instance.id, linkIds.join(',')],
    enabled: linkIds.length > 0,
    queryFn: async ({ signal }) => {
      const batches: string[][] = []
      for (let offset = 0; offset < linkIds.length; offset += COUNTERS_BATCH_SIZE) {
        batches.push(linkIds.slice(offset, offset + COUNTERS_BATCH_SIZE))
      }
      const results = await Promise.all(
        batches.map((ids) => getLinkCounters(instance, { id: ids.join(',') }, signal)),
      )
      return results.flat()
    },
    staleTime: 30_000,
  })

  const visitsById = useMemo(() => {
    const map = new Map<string, number>()
    for (const row of batchCountersQuery.data ?? []) {
      if (row.id) map.set(row.id, row.visits)
    }
    return map
  }, [batchCountersQuery.data])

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
    availableTags: tagsQuery.data ?? [],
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
