import { AlertCircle, Inbox, LoaderCircle } from 'lucide-react'
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { UNASSIGNED_OWNER } from '#shared/types/link'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { LinkCountersContext, useLinkCounters } from '@/hooks/use-link-counters'
import { apiFetch } from '@/lib/api'
import { useLinksStore } from '@/stores/useLinksStore'
import type { DashboardLink, DashboardLinkListResponse } from '@/types/dashboard-links'

import { LinkCard } from './LinkCard'
import { LinkSkeleton } from './LinkSkeleton'

const PAGE_LIMIT = 24
type LinkListStatus = 'loading' | 'ready' | 'complete' | 'error'
type LinkListAction = { type: LinkListStatus }

function linkListStatusReducer(_: LinkListStatus, action: LinkListAction): LinkListStatus {
  return action.type
}

export function LinksList() {
  const { t } = useTranslation()
  const status = useLinksStore((state) => state.status)
  const sort = useLinksStore((state) => state.sort)
  const tag = useLinksStore((state) => state.tag)
  const domain = useLinksStore((state) => state.domain)
  const owner = useLinksStore((state) => state.owner)
  const setSort = useLinksStore((state) => state.setSort)
  const subscribeLinkUpdate = useLinksStore((state) => state.subscribeLinkUpdate)

  const [links, setLinks] = useState<DashboardLink[]>([])
  const [listStatus, dispatchListStatus] = useReducer(linkListStatusReducer, 'loading')

  const cursorRef = useRef('')
  const loadingRef = useRef(false)
  const completeRef = useRef(false)
  const generationRef = useRef(0)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const { countersMap, counterErrorIds, fetchCounters, resetCounters, retryCounter } =
    useLinkCounters()

  const countersContextValue = useMemo(
    () => ({ countersMap, counterErrorIds, retryCounter }),
    [countersMap, counterErrorIds, retryCounter],
  )

  const loadPage = useCallback(
    async (isReset = false) => {
      if (!isReset && (loadingRef.current || completeRef.current)) return

      const generation = isReset ? ++generationRef.current : generationRef.current
      if (isReset) {
        cursorRef.current = ''
        completeRef.current = false
        dispatchListStatus({ type: 'loading' })
      }

      loadingRef.current = true
      if (!isReset) dispatchListStatus({ type: 'loading' })

      try {
        const data = await apiFetch<DashboardLinkListResponse>('/api/link/list', {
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

        if (generation !== generationRef.current) return

        const nextLinks = data.links.filter(Boolean)
        setLinks((prev) => {
          const base = isReset ? [] : prev
          const existingSlugs = new Set(base.map((item) => item.slug))
          return base.concat(nextLinks.filter((item) => !existingSlugs.has(item.slug)))
        })
        cursorRef.current = data.cursor
        completeRef.current = data.list_complete
        dispatchListStatus({ type: data.list_complete ? 'complete' : 'ready' })

        const ids = nextLinks.map((item) => item.id).filter(Boolean)
        if (ids.length) void fetchCounters(ids)
      } catch (error) {
        if (generation !== generationRef.current) return
        console.error(error)
        dispatchListStatus({ type: 'error' })
      } finally {
        if (generation === generationRef.current) {
          loadingRef.current = false
        }
      }
    },
    [sort, status, tag, domain, owner, fetchCounters],
  )

  useEffect(() => {
    resetCounters()
    void loadPage(true)
  }, [loadPage, resetCounters])

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel || listStatus === 'complete' || listStatus === 'error') return

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) void loadPage(false)
      },
      { rootMargin: '240px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [loadPage, listStatus, links.length])

  useEffect(() => {
    const matchesCurrentFilters = (link: DashboardLink) => {
      const isExpired = Boolean(link.expiration && link.expiration <= Math.floor(Date.now() / 1000))
      const matchesOwner =
        !owner || (owner === UNASSIGNED_OWNER ? !link.ownerEmail : link.ownerEmail === owner)
      return (
        (status === 'expired') === isExpired &&
        (!tag || link.tags?.includes(tag)) &&
        (!domain || link.domain === domain) &&
        matchesOwner
      )
    }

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
          if (matchesCurrentFilters(merged))
            return prev.map((item, idx) => (idx === index ? merged : item))
          return prev.filter((_, idx) => idx !== index)
        })
        return
      }

      if (!matchesCurrentFilters(link)) return

      if (sort !== 'newest') {
        setSort('newest')
        return
      }

      setLinks((prev) => [link, ...prev.filter((item) => item.slug !== link.slug)])
      void fetchCounters([link.id])
    })
  }, [status, sort, tag, domain, owner, setSort, subscribeLinkUpdate, fetchCounters])

  return (
    <LinkCountersContext.Provider value={countersContextValue}>
      {links.length > 0 ? (
        <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {links.map((link) => (
            <LinkCard key={link.slug} link={link} />
          ))}
        </section>
      ) : listStatus === 'loading' ? (
        <output aria-live="polite" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <LinkSkeleton key={index} />
          ))}
          <span className="sr-only">{t('dashboard.loading')}</span>
        </output>
      ) : null}

      {links.length > 0 ? (
        <div ref={sentinelRef} className="flex min-h-14 items-center justify-center py-4">
          {listStatus === 'loading' ? (
            <output aria-live="polite" className="inline-flex items-center">
              <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" />
              <span className="sr-only">{t('dashboard.loading')}</span>
            </output>
          ) : listStatus === 'complete' ? (
            <span className="text-sm text-muted-foreground">{t('links.no_more')}</span>
          ) : null}
        </div>
      ) : null}

      {listStatus === 'complete' && links.length === 0 ? (
        <Card>
          <CardContent className="flex min-h-48 flex-col items-center justify-center gap-3 text-center text-muted-foreground">
            <Inbox className="size-8" aria-hidden="true" />
            <p className="text-sm">{t('links.no_filtered_results')}</p>
          </CardContent>
        </Card>
      ) : null}

      {listStatus === 'error' ? (
        <Alert variant="destructive" className="mx-auto max-w-xl">
          <AlertCircle aria-hidden="true" />
          <AlertTitle>{t('links.load_failed')}</AlertTitle>
          <AlertDescription>
            <Button
              type="button"
              variant="link"
              size="sm"
              className="text-destructive"
              onClick={() => {
                void loadPage(false)
              }}
            >
              {t('common.try_again')}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
    </LinkCountersContext.Provider>
  )
}
