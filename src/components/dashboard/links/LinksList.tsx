import { AlertCircle, CheckSquare, Inbox, LoaderCircle, Trash2 } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { LinkCountersContext } from '@/hooks/use-link-counters'
import { useLinksStore } from '@/stores/useLinksStore'

import { DeleteLinkDialog } from './DeleteLinkDialog'
import { LinkCard } from './LinkCard'
import { LinkSkeleton } from './LinkSkeleton'
import { type LinkFeedFilters, useLinksFeed } from './use-links-feed'

export function LinksListSkeleton() {
  const tagged = useLinksStore((state) => Boolean(state.tag))
  const { t } = useTranslation()
  return (
    <div className="space-y-3">
      <Skeleton className="ml-auto h-6 w-16" />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <LinkSkeleton key={index} tagged={tagged} />
        ))}
      </div>
      <output className="sr-only">{t('dashboard.loading')}</output>
    </div>
  )
}

export function LinksList() {
  const status = useLinksStore((state) => state.status)
  const sort = useLinksStore((state) => state.sort)
  const tag = useLinksStore((state) => state.tag)
  const domain = useLinksStore((state) => state.domain)
  const owner = useLinksStore((state) => state.owner)
  const filters: LinkFeedFilters = { status, sort, tag, domain, owner }
  const filterKey = `${status}|${sort}|${tag}|${domain}|${owner}`
  return <FilteredLinks key={filterKey} filters={filters} />
}

function FilteredLinks({ filters }: { filters: LinkFeedFilters }) {
  const { t } = useTranslation()
  const notifyLinkUpdate = useLinksStore((state) => state.notifyLinkUpdate)
  const { links, listStatus, sentinelRef, countersContextValue, loadNextPage } =
    useLinksFeed(filters)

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

  const selectedLinks = useMemo(
    () => (selectedSlugs?.size ? links.filter((item) => selectedSlugs.has(item.slug)) : []),
    [links, selectedSlugs],
  )
  const allSelected = links.length > 0 && selectedLinks.length === links.length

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
        <LinksListSkeleton />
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
              onClick={loadNextPage}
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
