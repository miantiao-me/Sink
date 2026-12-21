import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'

import { isSyntheticSearchId } from '../api/parsers'
import {
  APIError,
  getUserErrorMessage,
  isAbortError,
  type LinkCounters,
  type LinkSortOrder,
  type LinkStatusFilter,
  type SinkLink,
  type TagSummary,
} from '../api/types'
import { copyAppText } from '../clipboard'
import { buildShortURL, extractHost } from '../formatters'
import { t } from '../i18n'
import { useSession } from '../session/provider'
import {
  createEmptyPages,
  findCachedLinkById,
  findCachedLinkBySlug,
  mergeDiscoveredDomains,
  removeLinkFromPages,
  upsertLinkInPages,
  type FilterPages,
  type LinksQueryScope,
} from './store-reducers'

export type {
  FilterActivity,
  FilterLoadPhase,
  FilterPageState,
  LinksQueryScope,
} from './store-reducers'

export interface DeleteLinkResult {
  ok: boolean
  unauthorized?: boolean
  message?: string
}

interface LinksStoreValue {
  pages: FilterPages
  tags: TagSummary[]
  /** Accumulated custom domains from instance config + discovered links. */
  knownDomains: string[]
  /** Increments on link edit/delete so active search results stay synchronized. */
  mutationVersion: number
  scope: LinksQueryScope
  setSort: (sort: LinkSortOrder) => void
  setTagFilter: (tag?: string) => void
  setDomainFilter: (domain?: string) => void
  refresh: (filter: LinkStatusFilter) => Promise<void>
  ensureLoaded: (filter: LinkStatusFilter) => Promise<void>
  loadMore: (filter: LinkStatusFilter) => Promise<void>
  refreshTags: () => Promise<void>
  searchRemote: (params: {
    query: string
    status: LinkStatusFilter
    signal?: AbortSignal
  }) => Promise<SinkLink[]>
  deleteLink: (link: SinkLink, options?: { deleteAssets?: boolean }) => Promise<DeleteLinkResult>
  quickCreateLink: (url: string) => Promise<SinkLink>
  upsertLocal: (link: SinkLink, options?: { insertIntoList?: boolean }) => void
  findLinkById: (id: string) => SinkLink | undefined
  findLinkBySlug: (slug: string) => SinkLink | undefined
  fetchLinkBySlug: (slug: string, signal?: AbortSignal) => Promise<SinkLink | null>
}

const LinksStoreContext = createContext<LinksStoreValue | null>(null)
const LinkCountersContext = createContext<Record<string, LinkCounters> | null>(null)

export function LinksStoreProvider({ children }: { children: ReactNode }) {
  const { api, serverURL, instanceConfig, handleAuthFailure } = useSession()
  const [pages, setPages] = useState<FilterPages>(createEmptyPages)
  const [counters, setCounters] = useState<Record<string, LinkCounters>>({})
  const [tags, setTags] = useState<TagSummary[]>([])
  const [discoveredDomains, setDiscoveredDomains] = useState<string[]>([])
  const [detailCache, setDetailCache] = useState<Record<string, SinkLink>>({})
  const [mutationVersion, setMutationVersion] = useState(0)
  const [scope, setScope] = useState<LinksQueryScope>({ sort: 'newest' })

  const pagesRef = useRef(pages)
  pagesRef.current = pages
  const countersRef = useRef(counters)
  countersRef.current = counters
  const detailCacheRef = useRef(detailCache)
  detailCacheRef.current = detailCache
  const scopeRef = useRef(scope)
  scopeRef.current = scope

  // Monotonically increasing epoch per instance prevents stale responses from
  // a previous instance from overwriting a newly selected instance.
  const instanceEpochRef = useRef(0)
  const genRef = useRef<Record<LinkStatusFilter, number>>({
    active: 0,
    expired: 0,
    all: 0,
  })

  const recordDomainsFromLinks = useCallback((links: readonly SinkLink[]) => {
    setDiscoveredDomains((prev) => mergeDiscoveredDomains(prev, links))
  }, [])

  const handleEpochAuthError = useCallback(
    (epoch: number, err: unknown): boolean => {
      if (
        instanceEpochRef.current === epoch &&
        err instanceof APIError &&
        err.code === 'unauthorized'
      ) {
        handleAuthFailure()
        return true
      }
      return false
    },
    [handleAuthFailure],
  )

  useEffect(() => {
    instanceEpochRef.current += 1
    genRef.current = {
      active: genRef.current.active + 1,
      expired: genRef.current.expired + 1,
      all: genRef.current.all + 1,
    }
    setPages(createEmptyPages())
    setCounters({})
    setTags([])
    setDiscoveredDomains([])
    setDetailCache({})
    setScope({ sort: 'newest' })
    setMutationVersion((v) => v + 1)
  }, [api])

  const fetchCounters = useCallback(
    async (ids: string[], onlyMissing = false) => {
      if (!api || ids.length === 0) return
      const epoch = instanceEpochRef.current
      const targets = onlyMissing ? ids.filter((id) => !countersRef.current[id]) : ids
      if (targets.length === 0) return
      try {
        const rows = await api.counters({ ids: targets })
        if (instanceEpochRef.current !== epoch) return
        setCounters((prev) => {
          const next = { ...prev }
          for (const row of rows) {
            if (row.id) {
              next[row.id] = {
                visits: row.visits,
                visitors: row.visitors,
                referers: row.referers,
              }
            }
          }
          return next
        })
      } catch (err) {
        handleEpochAuthError(epoch, err)
      }
    },
    [api, handleEpochAuthError],
  )

  const mapError = useCallback(
    (
      err: unknown,
    ): {
      message: string | null
      storageNotReady: boolean
      unauthorized: boolean
    } => {
      if (err instanceof APIError && err.code === 'unauthorized') {
        handleAuthFailure()
        return { message: null, storageNotReady: false, unauthorized: true }
      }
      return {
        message: getUserErrorMessage(err, t('common.something_wrong')),
        storageNotReady: err instanceof APIError && err.code === 'storageNotReady',
        unauthorized: false,
      }
    },
    [handleAuthFailure],
  )

  const refreshTags = useCallback(async () => {
    if (!api) return
    const epoch = instanceEpochRef.current
    try {
      const result = await api.listTags()
      if (instanceEpochRef.current !== epoch) return
      setTags(result)
    } catch (err) {
      handleEpochAuthError(epoch, err)
    }
  }, [api, handleEpochAuthError])

  useEffect(() => {
    if (api) void refreshTags()
  }, [api, refreshTags])

  const resetPagesForScopeChange = useCallback(() => {
    genRef.current = {
      active: genRef.current.active + 1,
      expired: genRef.current.expired + 1,
      all: genRef.current.all + 1,
    }
    setPages(createEmptyPages())
  }, [])

  const setSort = useCallback(
    (sort: LinkSortOrder) => {
      if (scopeRef.current.sort === sort) return
      setScope((prev) => ({ ...prev, sort }))
      resetPagesForScopeChange()
    },
    [resetPagesForScopeChange],
  )

  const setTagFilter = useCallback(
    (tag?: string) => {
      if (scopeRef.current.tag === tag) return
      setScope((prev) => ({ ...prev, tag }))
      resetPagesForScopeChange()
    },
    [resetPagesForScopeChange],
  )

  const setDomainFilter = useCallback(
    (domain?: string) => {
      if (scopeRef.current.domain === domain) return
      setScope((prev) => ({ ...prev, domain }))
      resetPagesForScopeChange()
    },
    [resetPagesForScopeChange],
  )

  const refresh = useCallback(
    async (filter: LinkStatusFilter) => {
      if (!api) return
      const epoch = instanceEpochRef.current
      const generation = ++genRef.current[filter]
      const activeScope = scopeRef.current

      setPages((prev) => {
        const current = prev[filter]
        return {
          ...prev,
          [filter]: {
            ...current,
            phase: current.phase === 'ready' ? 'ready' : 'loading',
            activity: current.phase === 'ready' ? 'refreshing' : 'idle',
            error: null,
          },
        }
      })

      try {
        const res = await api.listLinks({
          limit: 100,
          status: filter,
          sort: activeScope.sort,
          tag: activeScope.tag,
          domain: activeScope.domain,
        })
        if (instanceEpochRef.current !== epoch || genRef.current[filter] !== generation) {
          return
        }
        recordDomainsFromLinks(res.links)
        setPages((prev) => ({
          ...prev,
          [filter]: {
            phase: 'ready',
            activity: 'idle',
            links: res.links,
            cursor: res.cursor,
            listComplete: res.listComplete,
            error: null,
          },
        }))
        await fetchCounters(res.links.map((l) => l.id))
      } catch (err) {
        if (
          isAbortError(err) ||
          instanceEpochRef.current !== epoch ||
          genRef.current[filter] !== generation
        ) {
          return
        }
        const { message, storageNotReady } = mapError(err)
        setPages((prev) => {
          const current = prev[filter]
          return {
            ...prev,
            [filter]: {
              ...current,
              phase: storageNotReady
                ? 'storageNotReady'
                : current.phase === 'loading'
                  ? 'idle'
                  : current.phase,
              activity: 'idle',
              error: message,
            },
          }
        })
      }
    },
    [api, fetchCounters, mapError, recordDomainsFromLinks],
  )

  const ensureLoaded = useCallback(
    async (filter: LinkStatusFilter) => {
      const current = pagesRef.current[filter]
      if (current.phase === 'ready') {
        await fetchCounters(
          current.links.map((l) => l.id),
          true,
        )
        return
      }
      if (current.phase === 'loading') return
      await refresh(filter)
    },
    [fetchCounters, refresh],
  )

  const loadMore = useCallback(
    async (filter: LinkStatusFilter) => {
      if (!api) return
      const current = pagesRef.current[filter]
      if (
        current.phase !== 'ready' ||
        current.listComplete ||
        current.activity !== 'idle' ||
        !current.cursor
      ) {
        return
      }
      const epoch = instanceEpochRef.current
      const generation = genRef.current[filter]
      const activeScope = scopeRef.current

      setPages((prev) => ({
        ...prev,
        [filter]: { ...prev[filter], activity: 'loadingMore' },
      }))

      try {
        const res = await api.listLinks({
          limit: 100,
          cursor: current.cursor,
          status: filter,
          sort: activeScope.sort,
          tag: activeScope.tag,
          domain: activeScope.domain,
        })
        if (instanceEpochRef.current !== epoch || genRef.current[filter] !== generation) {
          return
        }
        recordDomainsFromLinks(res.links)
        setPages((prev) => {
          const existingIds = new Set(prev[filter].links.map((l) => l.id))
          const appended = res.links.filter((l) => !existingIds.has(l.id))
          return {
            ...prev,
            [filter]: {
              ...prev[filter],
              links: [...prev[filter].links, ...appended],
              cursor: res.cursor,
              listComplete: res.listComplete,
              activity: 'idle',
            },
          }
        })
        await fetchCounters(
          res.links.map((l) => l.id),
          true,
        )
      } catch (err) {
        if (
          isAbortError(err) ||
          instanceEpochRef.current !== epoch ||
          genRef.current[filter] !== generation
        ) {
          return
        }
        const { message } = mapError(err)
        setPages((prev) => ({
          ...prev,
          [filter]: {
            ...prev[filter],
            activity: 'idle',
            error: message,
          },
        }))
      }
    },
    [api, fetchCounters, mapError, recordDomainsFromLinks],
  )

  const searchRemote = useCallback(
    async ({
      query,
      status,
      signal,
    }: {
      query: string
      status: LinkStatusFilter
      signal?: AbortSignal
    }): Promise<SinkLink[]> => {
      if (!api || !query.trim()) return []
      const epoch = instanceEpochRef.current
      const activeScope = scopeRef.current
      const results = await api.searchLinks({
        q: query.trim(),
        status,
        tag: activeScope.tag,
        domain: activeScope.domain,
        limit: 50,
        signal,
      })

      if (instanceEpochRef.current !== epoch) return []
      recordDomainsFromLinks(results)

      // Hydrate search items from local pages / detail cache whenever available so rows
      // keep their real `id`, timestamps, password/expiration badges, and counters.
      const hydrated = results.map(
        (item) => findCachedLinkBySlug(pagesRef.current, detailCacheRef.current, item.slug) ?? item,
      )

      const realIds = hydrated.map((l) => l.id).filter((id) => !isSyntheticSearchId(id))
      if (realIds.length > 0) {
        fetchCounters(realIds, true).catch(() => {})
      }
      return hydrated
    },
    [api, fetchCounters, recordDomainsFromLinks],
  )

  const deleteLink = useCallback(
    async (link: SinkLink, options?: { deleteAssets?: boolean }): Promise<DeleteLinkResult> => {
      if (!api) return { ok: false, unauthorized: true }
      const epoch = instanceEpochRef.current
      const slugKey = link.slug.trim().toLowerCase()
      try {
        await api.deleteLink(link.slug, options)
        if (instanceEpochRef.current !== epoch) return { ok: true }

        setPages((prev) => removeLinkFromPages(prev, link))
        setDetailCache((prev) => {
          if (!(slugKey in prev)) return prev
          const next = { ...prev }
          delete next[slugKey]
          return next
        })
        setCounters((prev) => {
          if (!(link.id in prev)) return prev
          const next = { ...prev }
          delete next[link.id]
          return next
        })
        setMutationVersion((v) => v + 1)
        refreshTags().catch(() => {})
        return { ok: true }
      } catch (err) {
        const mapped = mapError(err)
        return {
          ok: false,
          unauthorized: mapped.unauthorized,
          message: mapped.message ?? undefined,
        }
      }
    },
    [api, mapError, refreshTags],
  )

  const upsertLocal = useCallback(
    (link: SinkLink, options?: { insertIntoList?: boolean }) => {
      const insertIntoList = options?.insertIntoList ?? true
      const slugKey = link.slug.trim().toLowerCase()
      recordDomainsFromLinks([link])

      setDetailCache((prev) => ({ ...prev, [slugKey]: link }))
      setPages((prev) => upsertLinkInPages(prev, link, scopeRef.current, insertIntoList))

      if (insertIntoList) {
        setMutationVersion((v) => v + 1)
        refreshTags().catch(() => {})
      }
    },
    [recordDomainsFromLinks, refreshTags],
  )

  const quickCreateLink = useCallback(
    async (url: string): Promise<SinkLink> => {
      if (!api) throw new APIError('unauthorized')
      const created = await api.createLink({ url: url.trim() })
      upsertLocal(created, { insertIntoList: true })
      await copyAppText(buildShortURL(serverURL, created.slug, created.domain))
      return created
    },
    [api, serverURL, upsertLocal],
  )

  const findLinkById = useCallback(
    (id: string): SinkLink | undefined =>
      findCachedLinkById(pagesRef.current, detailCacheRef.current, id),
    [],
  )

  const findLinkBySlug = useCallback(
    (slug: string): SinkLink | undefined =>
      findCachedLinkBySlug(pagesRef.current, detailCacheRef.current, slug),
    [],
  )

  const fetchLinkBySlug = useCallback(
    async (slug: string, signal?: AbortSignal): Promise<SinkLink | null> => {
      const cached = findLinkBySlug(slug)
      if (cached) return cached
      if (!api) return null
      const epoch = instanceEpochRef.current
      try {
        const fetched = await api.queryLink(slug, signal)
        if (instanceEpochRef.current !== epoch) return null
        // Cache for detail/search lookup without inserting an old link at row 0 of the list.
        upsertLocal(fetched, { insertIntoList: false })
        fetchCounters([fetched.id], true).catch(() => {})
        return fetched
      } catch (err) {
        if (isAbortError(err)) return null
        handleEpochAuthError(epoch, err)
        return null
      }
    },
    [api, fetchCounters, findLinkBySlug, handleEpochAuthError, upsertLocal],
  )

  const prevKnownDomainsRef = useRef<string[]>([])
  const knownDomains = useMemo(() => {
    const set = new Set<string>(discoveredDomains)
    if (instanceConfig?.domains) {
      for (const dom of instanceConfig.domains) {
        if (dom.trim()) set.add(dom.trim().toLowerCase())
      }
    }
    const baseHost = serverURL ? extractHost(serverURL).toLowerCase() : ''
    if (baseHost && set.size > 0) {
      set.add(baseHost)
    }
    const next = Array.from(set).sort()
    const prev = prevKnownDomainsRef.current
    if (prev.length === next.length && prev.every((value, index) => value === next[index])) {
      return prev
    }
    prevKnownDomainsRef.current = next
    return next
  }, [discoveredDomains, instanceConfig, serverURL])

  const value = useMemo<LinksStoreValue>(
    () => ({
      pages,
      tags,
      knownDomains,
      mutationVersion,
      scope,
      setSort,
      setTagFilter,
      setDomainFilter,
      refresh,
      ensureLoaded,
      loadMore,
      refreshTags,
      searchRemote,
      deleteLink,
      quickCreateLink,
      upsertLocal,
      findLinkById,
      findLinkBySlug,
      fetchLinkBySlug,
    }),
    [
      pages,
      tags,
      knownDomains,
      mutationVersion,
      scope,
      setSort,
      setTagFilter,
      setDomainFilter,
      refresh,
      ensureLoaded,
      loadMore,
      refreshTags,
      searchRemote,
      deleteLink,
      quickCreateLink,
      upsertLocal,
      findLinkById,
      findLinkBySlug,
      fetchLinkBySlug,
    ],
  )

  return (
    <LinksStoreContext.Provider value={value}>
      <LinkCountersContext.Provider value={counters}>{children}</LinkCountersContext.Provider>
    </LinksStoreContext.Provider>
  )
}

export function useLinksStore(): LinksStoreValue {
  const ctx = useContext(LinksStoreContext)
  if (!ctx) {
    throw new Error('useLinksStore must be used inside <LinksStoreProvider>')
  }
  return ctx
}

export function useLinkCounters(): Record<string, LinkCounters> {
  const ctx = useContext(LinkCountersContext)
  if (!ctx) {
    throw new Error('useLinkCounters must be used inside <LinksStoreProvider>')
  }
  return ctx
}

export function useLinkCounter(id?: string): LinkCounters | undefined {
  const counters = useLinkCounters()
  return id ? counters[id] : undefined
}
