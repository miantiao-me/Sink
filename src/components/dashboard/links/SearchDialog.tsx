import { useNavigate } from '@tanstack/react-router'
import { Link2, LoaderCircle, SearchIcon } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { SearchPanelInput } from '@/components/dashboard/SearchPanelInput'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Kbd } from '@/components/ui/kbd'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { getDashboardLinkDetailSearch } from '@/hooks/use-dashboard-route-state'
import { useDebouncedSearch } from '@/hooks/use-debounced-search'
import { useLinkSearchSelector } from '@/hooks/use-link-search-selector'
import { useMediaQuery } from '@/hooks/use-media-query'
import { apiFetch } from '@/lib/api'
import { useLinksStore } from '@/stores/useLinksStore'
import type { DashboardLinkSearchItem } from '@/types/dashboard-links'

export function LinksSearchDialog() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const isDesktop = useMediaQuery('(min-width: 640px)', true)
  const resolveSearchSelector = useLinkSearchSelector()

  const status = useLinksStore((state) => state.status)
  const tag = useLinksStore((state) => state.tag)
  const domain = useLinksStore((state) => state.domain)
  const owner = useLinksStore((state) => state.owner)

  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')

  const searchLinks = useCallback(
    (query: string, signal: AbortSignal) => {
      const selector = resolveSearchSelector(query)
      if (!selector) return Promise.resolve([])

      return apiFetch<DashboardLinkSearchItem[]>('/api/link/search', {
        signal,
        query: {
          ...selector,
          limit: 20,
          status,
          ...(tag ? { tag } : {}),
          ...(domain ? { domain } : {}),
          ...(owner ? { owner } : {}),
        },
      })
    },
    [resolveSearchSelector, status, tag, domain, owner],
  )
  const {
    status: searchStatus,
    results: links,
    searchFor,
    reset: resetSearch,
    retry: retrySearch,
  } = useDebouncedSearch({
    search: searchLinks,
  })

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() === 'k' && (event.metaKey || event.ctrlKey)) {
        event.preventDefault()
        setIsOpen(true)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open)
    resetSearch()
    setSearchTerm('')
  }

  const handleInputChange = (value: string) => {
    setSearchTerm(value)
    searchFor(value)
  }

  const selectLink = (link: DashboardLinkSearchItem) => {
    handleOpenChange(false)
    void navigate({
      to: '/dashboard/link',
      search: getDashboardLinkDetailSearch(link.slug),
    })
  }

  const visibleTags = (link: DashboardLinkSearchItem) => {
    const normalizedQuery = searchTerm.trim().toLowerCase()
    return (link.tags ?? [])
      .toSorted((a, b) => Number(b.includes(normalizedQuery)) - Number(a.includes(normalizedQuery)))
      .slice(0, 3)
  }

  const triggerButton = (
    <Button
      data-link-search-trigger=""
      variant="outline"
      className="min-w-0 flex-1 justify-start text-muted-foreground sm:w-32 sm:flex-none md:w-48"
    >
      <SearchIcon className="size-4 shrink-0" aria-hidden="true" />
      <span className="hidden min-w-0 flex-1 truncate text-start md:inline-flex">
        {t('links.search_placeholder')}
      </span>
      <span className="inline-flex min-w-0 flex-1 truncate text-start md:hidden">
        {t('common.search')}
      </span>
      <Kbd className="ms-auto hidden sm:flex">
        <span>⌘</span>K
      </Kbd>
    </Button>
  )

  const searchContent = (
    <div className="flex h-full min-h-0 flex-1 flex-col sm:h-auto">
      <SearchPanelInput
        size="lg"
        value={searchTerm}
        onValueChange={handleInputChange}
        bordered={searchStatus !== 'idle'}
        aria-label={t('links.search_placeholder')}
        placeholder={t('links.search_placeholder')}
      />

      {searchStatus !== 'idle' ? (
        <div className="max-h-none min-h-0 flex-1 overflow-y-auto p-1 sm:max-h-[320px] sm:flex-none">
          {searchStatus === 'loading' ? (
            <output
              aria-live="polite"
              className="flex min-h-32 items-center justify-center gap-2 p-6 text-center text-sm text-muted-foreground"
            >
              <LoaderCircle
                className="size-4 shrink-0 motion-safe:animate-spin"
                aria-hidden="true"
              />
              <span>{t('links.search_loading')}</span>
            </output>
          ) : searchStatus === 'error' ? (
            <div
              role="alert"
              className="flex min-h-32 flex-col items-center justify-center gap-3 p-6 text-center text-sm text-destructive"
            >
              <p className="font-medium">{t('links.search_failed')}</p>
              <Button type="button" variant="outline" size="sm" onClick={retrySearch}>
                {t('common.try_again')}
              </Button>
            </div>
          ) : links.length === 0 ? (
            <output className="flex min-h-32 items-center justify-center p-6 text-center text-sm text-muted-foreground">
              {t('links.no_results')}
            </output>
          ) : (
            <div className="space-y-0.5 p-1">
              <div className="px-2 py-1 text-xs font-medium text-muted-foreground">
                {t('links.group_title')}
              </div>
              {links.map((link) => {
                const tags = visibleTags(link)
                const hiddenCount = Math.max(0, (link.tags?.length ?? 0) - 3)
                return (
                  <button
                    key={link.slug}
                    type="button"
                    onClick={() => selectLink(link)}
                    className="flex w-full items-start gap-2 rounded-md px-2 py-2 text-start text-sm outline-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent"
                  >
                    <Link2
                      className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex min-w-0 items-baseline gap-2">
                        <div
                          dir="ltr"
                          className="min-w-0 flex-1 truncate font-medium rtl:text-right"
                        >
                          {link.domain ? `${link.domain}/${link.slug}` : link.slug}
                        </div>
                        {link.comment ? (
                          <div className="max-w-32 shrink truncate text-xs text-muted-foreground">
                            {link.comment}
                          </div>
                        ) : null}
                      </div>
                      <div
                        dir="ltr"
                        className="truncate text-xs text-muted-foreground rtl:text-right"
                      >
                        {link.url}
                      </div>
                      {tags.length > 0 ? (
                        <div className="flex min-w-0 flex-wrap gap-1">
                          {tags.map((tagName) => (
                            <Badge key={tagName} variant="outline" className="max-w-32 truncate">
                              {tagName}
                            </Badge>
                          ))}
                          {hiddenCount > 0 ? (
                            <Badge variant="outline" className="shrink-0 text-muted-foreground">
                              +{hiddenCount}
                            </Badge>
                          ) : null}
                        </div>
                      ) : null}
                    </div>
                    <span
                      className="hidden text-xs text-muted-foreground sm:block"
                      aria-hidden="true"
                    >
                      ↵
                    </span>
                  </button>
                )
              })}
            </div>
          )}
        </div>
      ) : null}
    </div>
  )

  if (isDesktop) {
    return (
      <Dialog open={isOpen} onOpenChange={handleOpenChange}>
        <DialogTrigger render={triggerButton} />
        <DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-lg" showCloseButton={false}>
          <DialogHeader className="sr-only">
            <DialogTitle>{t('links.search_placeholder')}</DialogTitle>
          </DialogHeader>
          {searchContent}
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Sheet open={isOpen} onOpenChange={handleOpenChange}>
      <SheetTrigger render={triggerButton} />
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="h-[75dvh] gap-0 overscroll-contain rounded-t-xl p-0 pb-[calc(1rem+env(safe-area-inset-bottom))]"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>{t('links.search_placeholder')}</SheetTitle>
        </SheetHeader>
        {searchContent}
      </SheetContent>
    </Sheet>
  )
}
