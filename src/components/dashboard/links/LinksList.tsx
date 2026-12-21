import { AlertCircle, CheckSquare, Inbox, LoaderCircle, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { UNASSIGNED_OWNER } from '#shared/types/link'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { LinkCountersContext, useLinkCounters } from '@/hooks/use-link-counters'
import { apiFetch } from '@/lib/api'
import { useLinksStore } from '@/stores/useLinksStore'
import type { DashboardLink, DashboardLinkListResponse } from '@/types/dashboard-links'

import { DeleteLinkDialog } from './DeleteLinkDialog'
import { LinkCard } from './LinkCard'
import { LinkSkeleton } from './LinkSkeleton'

const PAGE_LIMIT = 24
type LinkListStatus = 'loading' | 'ready' | 'complete' | 'error'

export function LinksList() {
  const status = useLinksStore((state) => state.status)
  const sort = useLinksStore((state) => state.sort)
  const tag = useLinksStore((state) => state.tag)
  const domain = useLinksStore((state) => state.domain)
  const owner = useLinksStore((state) => state.owner)
  const filters = { status, sort, tag, domain, owner }
  return <FilteredLinks key={JSON.stringify(filters)} {...filters} />
}

type LinkFilters = Pick<
  ReturnType<typeof useLinksStore.getState>,
  'status' | 'sort' | 'tag' | 'domain' | 'owner'
>

function FilteredLinks({ status, sort, tag, domain, owner }: LinkFilters) {
  const { t } = useTranslation()
  const setSort = useLinksStore((state) => state.setSort)
  const notifyLinkUpdate = useLinksStore((state) => state.notifyLinkUpdate)
  const subscribeLinkUpdate = useLinksStore((state) => state.subscribeLinkUpdate)

  const [links, setLinks] = useState<DashboardLink[]>([])
  const [listStatus, setListStatus] = useState<LinkListStatus>('loading')
  const [selectedSlugs, setSelectedSlugs] = useState<Set<string> | null>(null)
  const selectionMode = selectedSlugs !== null
  const [batchDeleteOpen, setBatchDeleteOpen] = useState(false)

  const toggleSelectSlug = useCallback((slug: string) => {
    setSelectedSlugs((prev) => {
      const next = new Set(prev)
      if (next.has(slug)) next.delete(slug)
      else next.add(slug)
      return next
    })
  }, [])

  const cursorRef = useRef<string | null>('')
  const request = useRef<AbortController | null>(null)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  const { countersMap, counterErrorIds, fetchCounters, retryCounter } = useLinkCounters()

  const countersContextValue = useMemo(
    () => ({ countersMap, counterErrorIds, retryCounter }),
    [countersMap, counterErrorIds, retryCounter],
  )

  const loadPage = useCallback(async () => {
    if (request.current || cursorRef.current === null) return
    const controller = new AbortController()
    request.current = controller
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
      if (request.current === controller) request.current = null
    }
  }, [sort, status, tag, domain, owner, fetchCounters])

  useEffect(() => {
    void loadPage()
    return () => {
      request.current?.abort()
      request.current = null
    }
  }, [loadPage])

  const loadNextPage = useCallback(() => {
    if (request.current || cursorRef.current === null) return
    setListStatus('loading')
    void loadPage()
  }, [loadPage])

  const selectedLinks = useMemo(
    () => (selectedSlugs?.size ? links.filter((item) => selectedSlugs.has(item.slug)) : []),
    [links, selectedSlugs],
  )
  const allSelected = links.length > 0 && selectedLinks.length === links.length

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
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            {selectionMode ? (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-muted-foreground tabular-nums">
                  {t('links.batch.selected', { count: selectedLinks.length })}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  size="xs"
                  onClick={() => {
                    setSelectedSlugs(
                      allSelected ? new Set() : new Set(links.map((item) => item.slug)),
                    )
                  }}
                >
                  {allSelected ? t('dashboard.clear_selection') : t('links.batch.select_loaded')}
                </Button>
                {selectedLinks.length > 0 ? (
                  <Button
                    type="button"
                    variant="destructive"
                    size="xs"
                    onClick={() => setBatchDeleteOpen(true)}
                  >
                    <Trash2 aria-hidden="true" className="size-3.5" />
                    {t('links.batch.delete_selected')}
                  </Button>
                ) : null}
              </div>
            ) : null}

            <Button
              type="button"
              variant={selectionMode ? 'secondary' : 'ghost'}
              size="xs"
              className="ml-auto text-muted-foreground"
              onClick={() => setSelectedSlugs(selectionMode ? null : new Set())}
            >
              <CheckSquare aria-hidden="true" className="size-3.5" />
              {selectionMode ? t('links.batch.done') : t('links.batch.select_mode')}
            </Button>
          </div>

          <section className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {links.map((link) => (
              <LinkCard
                key={link.slug}
                link={link}
                selectable={selectionMode}
                selected={selectedSlugs?.has(link.slug)}
                onToggleSelect={toggleSelectSlug}
              />
            ))}
          </section>
        </div>
      ) : listStatus === 'loading' ? (
        <output aria-live="polite" className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }, (_, index) => (
            <LinkSkeleton key={index} />
          ))}
          <span className="sr-only">{t('dashboard.loading')}</span>
        </output>
      ) : null}

      {links.length > 0 || listStatus === 'ready' ? (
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
                loadNextPage()
              }}
            >
              {t('common.try_again')}
            </Button>
          </AlertDescription>
        </Alert>
      ) : null}
      <DeleteLinkDialog
        open={batchDeleteOpen}
        onOpenChange={setBatchDeleteOpen}
        slugs={selectedLinks.map((item) => item.slug)}
        onDeleted={(deletedSlugs) => {
          const removed = new Set(deletedSlugs)
          const remaining = new Set<string>()
          for (const item of selectedLinks) {
            if (removed.has(item.slug)) notifyLinkUpdate(item, 'delete')
            else remaining.add(item.slug)
          }
          setSelectedSlugs(remaining.size ? remaining : null)
        }}
      />
    </LinkCountersContext.Provider>
  )
}
