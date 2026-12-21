import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { UNASSIGNED_OWNER } from '#shared/types/link'
import { useLinkCounters } from '@/hooks/use-link-counters'
import { apiFetch } from '@/lib/api'
import { useLinksStore } from '@/stores/useLinksStore'
import type { DashboardLink, DashboardLinkListResponse } from '@/types/dashboard-links'

const PAGE_LIMIT = 24

export type LinkListStatus = 'loading' | 'ready' | 'complete' | 'error'

export type LinkFeedFilters = Pick<
  ReturnType<typeof useLinksStore.getState>,
  'status' | 'sort' | 'tag' | 'domain' | 'owner'
>

function matchesLinkFilters(link: DashboardLink, filters: LinkFeedFilters): boolean {
  const isExpired = Boolean(link.expiration && link.expiration <= Math.floor(Date.now() / 1000))
  const matchesOwner =
    !filters.owner ||
    (filters.owner === UNASSIGNED_OWNER ? !link.ownerEmail : link.ownerEmail === filters.owner)
  return (
    (filters.status === 'expired') === isExpired &&
    (!filters.tag || Boolean(link.tags?.includes(filters.tag))) &&
    (!filters.domain || link.domain === filters.domain) &&
    matchesOwner
  )
}

export function useLinksFeed(filters: LinkFeedFilters) {
  const { status, sort, tag, domain, owner } = filters
  const setSort = useLinksStore((state) => state.setSort)
  const subscribeLinkUpdate = useLinksStore((state) => state.subscribeLinkUpdate)

  const [links, setLinks] = useState<DashboardLink[]>([])
  const [listStatus, setListStatus] = useState<LinkListStatus>('loading')

  const cursorRef = useRef<string | null>('')
  const requestRef = useRef<AbortController | null>(null)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const { countersMap, counterErrorIds, fetchCounters, retryCounter } = useLinkCounters()
  const countersContextValue = useMemo(
    () => ({ countersMap, counterErrorIds, retryCounter }),
    [countersMap, counterErrorIds, retryCounter],
  )

  const loadPage = useCallback(async () => {
    if (requestRef.current || cursorRef.current === null) return
    const controller = new AbortController()
    requestRef.current = controller
    try {
      const data = await apiFetch<DashboardLinkListResponse>('/api/link/list', {
        signal: controller.signal,
        query: {
          limit: PAGE_LIMIT,
          cursor: cursorRef.current,
          sort,
          status,
          ...(tag ? { tag } : {}),
          ...(domain ? { domain } : {}),
          ...(owner ? { owner } : {}),
        },
      })

      if (controller.signal.aborted) return

      const nextLinks = data.links.filter(Boolean)
      setLinks((prev) => {
        const existingSlugs = new Set(prev.map((item) => item.slug))
        return prev.concat(nextLinks.filter((item) => !existingSlugs.has(item.slug)))
      })
      cursorRef.current = data.list_complete ? null : data.cursor
      setListStatus(data.list_complete ? 'complete' : 'ready')

      const ids = nextLinks.map((item) => item.id).filter(Boolean)
      if (ids.length) void fetchCounters(ids)
    } catch (error) {
      if (controller.signal.aborted) return
      console.error(error)
      setListStatus('error')
    } finally {
      if (requestRef.current === controller) requestRef.current = null
    }
  }, [sort, status, tag, domain, owner, fetchCounters])

  useEffect(() => {
    void loadPage()
    return () => {
      requestRef.current?.abort()
      requestRef.current = null
    }
  }, [loadPage])

  const loadNextPage = useCallback(() => {
    if (requestRef.current || cursorRef.current === null) return
    setListStatus('loading')
    void loadPage()
  }, [loadPage])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || listStatus !== 'ready') return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) loadNextPage()
      },
      { rootMargin: '240px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [loadNextPage, listStatus, links.length])

  useEffect(() => {
    const activeFilters = { status, sort, tag, domain, owner }
    return subscribeLinkUpdate(({ link, type }) => {
      if (type === 'delete') {
        setLinks((prev) => prev.filter((item) => item.slug !== link.slug))
        return
      }

      if (type === 'edit') {
        setLinks((prev) => {
          const index = prev.findIndex((item) => item.slug === link.slug)
          if (index === -1) return prev
          const existing = prev[index]!
          const merged: DashboardLink =
            link.ownerEmail === undefined && existing.ownerEmail !== undefined
              ? { ...link, ownerEmail: existing.ownerEmail }
              : link
          if (matchesLinkFilters(merged, activeFilters))
            return prev.map((item, idx) => (idx === index ? merged : item))
          return prev.filter((_, idx) => idx !== index)
        })
        return
      }

      if (!matchesLinkFilters(link, activeFilters)) return

      if (sort !== 'newest') {
        setSort('newest')
        return
      }

      setLinks((prev) => [link, ...prev.filter((item) => item.slug !== link.slug)])
      void fetchCounters([link.id])
    })
  }, [status, sort, tag, domain, owner, setSort, subscribeLinkUpdate, fetchCounters])

  return {
    links,
    listStatus,
    sentinelRef,
    countersContextValue,
    loadNextPage,
  }
}
