import { Check, ChevronsUpDown, LoaderCircle } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { VList } from 'virtua'

import { SearchPanelInput } from '@/components/dashboard/SearchPanelInput'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useDebouncedSearch } from '@/hooks/use-debounced-search'
import { useLinkSearchSelector } from '@/hooks/use-link-search-selector'
import { useMediaQuery } from '@/hooks/use-media-query'
import { apiFetch } from '@/lib/api'
import type { DashboardSlugFilters } from '@/lib/dashboard-query'
import { cn } from '@/lib/utils'
import type { DashboardLinkListResponse, DashboardLinkSearchItem } from '@/types/dashboard-links'

type FilterLink = Pick<DashboardLinkSearchItem, 'slug'>

export interface DashboardFiltersProps {
  filters?: DashboardSlugFilters
  fullWidth?: boolean
  debounce?: number
  ariaLabel?: string
  ariaLabelledby?: string
  onChange: (key: 'slug', value: string) => void
}

export function DashboardFilters({
  filters,
  fullWidth,
  debounce = 500,
  ariaLabel,
  ariaLabelledby,
  onChange,
}: DashboardFiltersProps) {
  const { t } = useTranslation()
  const isDesktop = useMediaQuery('(min-width: 640px)', true)
  const resolveSearchSelector = useLinkSearchSelector()

  const externalSlug = filters?.slug ?? ''
  const [selection, setSelection] = useState<{ syncedFrom: string; items: string[] }>(() => ({
    syncedFrom: externalSlug,
    items: externalSlug.split(',').filter(Boolean),
  }))

  // Reset local optimistic selection whenever the parent query string changes.
  const selectedLinks =
    selection.syncedFrom === externalSlug
      ? selection.items
      : externalSlug.split(',').filter(Boolean)

  const [isOpen, setIsOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')

  const emitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const searchLinks = useCallback(
    async (query: string, signal: AbortSignal) => {
      if (!query) {
        const { links } = await apiFetch<DashboardLinkListResponse>('/api/link/list', {
          signal,
          query: { status: 'all', limit: 50 },
        })
        return links
      }

      const selector = resolveSearchSelector(query)
      if (!selector) return []

      return apiFetch<FilterLink[]>('/api/link/search', {
        signal,
        query: {
          ...selector,
          limit: 50,
          status: 'all',
        },
      })
    },
    [resolveSearchSelector],
  )
  const {
    status: searchStatus,
    results: links,
    searchFor,
    reset: resetSearch,
    retry: retrySearch,
  } = useDebouncedSearch({ search: searchLinks, allowEmpty: true })

  useEffect(() => {
    return () => {
      if (emitTimerRef.current) clearTimeout(emitTimerRef.current)
    }
  }, [])

  const handleOpenChange = (open: boolean) => {
    setIsOpen(open)
    if (open) {
      searchFor('')
    } else {
      resetSearch()
      setSearchTerm('')
    }
  }

  const handleSearchChange = (value: string) => {
    setSearchTerm(value)
    searchFor(value)
  }

  const scheduleEmit = (nextItems: string[]) => {
    if (emitTimerRef.current) clearTimeout(emitTimerRef.current)

    const joined = nextItems.join(',')
    if (debounce === 0) {
      onChange('slug', joined)
      return
    }
    emitTimerRef.current = setTimeout(() => {
      onChange('slug', joined)
    }, debounce)
  }

  const updateSelectedLinks = (nextItems: string[]) => {
    setSelection({ syncedFrom: externalSlug, items: nextItems })
    scheduleEmit(nextItems)
  }

  const toggleSlug = (slug: string) => {
    const nextItems = selectedLinks.includes(slug)
      ? selectedLinks.filter((item) => item !== slug)
      : [...selectedLinks, slug]
    updateSelectedLinks(nextItems)
  }

  const triggerButton = (
    <Button
      type="button"
      variant="outline"
      aria-expanded={isOpen}
      aria-label={ariaLabelledby ? undefined : (ariaLabel ?? t('dashboard.realtime.filter_label'))}
      aria-labelledby={ariaLabelledby}
      className={cn('flex w-full justify-between', !fullWidth && 'sm:w-48')}
    >
      <div
        className={cn(
          'min-w-0 flex-1 truncate text-start',
          selectedLinks.length ? 'text-foreground' : 'text-muted-foreground',
        )}
      >
        {selectedLinks.length ? selectedLinks.join(', ') : t('dashboard.filter_placeholder')}
      </div>
      <ChevronsUpDown aria-hidden="true" className="ms-2 size-4 shrink-0 opacity-50" />
    </Button>
  )

  const filterPanel = (
    <div
      aria-busy={searchStatus === 'loading'}
      className="flex h-full min-h-0 flex-1 flex-col sm:h-auto"
    >
      <SearchPanelInput
        value={searchTerm}
        onValueChange={handleSearchChange}
        bordered={selectedLinks.length > 0 || searchStatus !== 'idle'}
        aria-label={t('dashboard.realtime.filter_search_label')}
        placeholder={t('dashboard.filter_placeholder')}
      />

      {selectedLinks.length > 0 ? (
        <div className="flex min-w-0 shrink-0 items-center gap-2 border-b px-3 py-1.5">
          <p className="flex min-w-0 flex-1 items-center gap-1 text-xs text-muted-foreground">
            <span className="shrink-0 tabular-nums">
              {t('dashboard.selected_count', { count: selectedLinks.length })}
            </span>
            <span aria-hidden="true">·</span>
            <span dir="ltr" className="min-w-0 truncate rtl:text-right">
              {selectedLinks.join(', ')}
            </span>
          </p>
          <Button type="button" variant="ghost" size="xs" onClick={() => updateSelectedLinks([])}>
            {t('dashboard.clear_selection')}
          </Button>
        </div>
      ) : null}

      {searchStatus === 'loading' ? (
        <output
          aria-live="polite"
          className="flex min-h-0 flex-1 items-center justify-center gap-2 p-4 text-sm text-muted-foreground sm:h-72 sm:flex-none"
        >
          <LoaderCircle className="size-4 motion-safe:animate-spin" aria-hidden="true" />
          <span>{t('dashboard.loading')}</span>
        </output>
      ) : searchStatus === 'error' ? (
        <div
          role="alert"
          className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 p-4 text-center sm:h-72 sm:flex-none"
        >
          <p className="text-sm text-destructive">{t('dashboard.realtime.links_error')}</p>
          <Button type="button" variant="outline" size="sm" onClick={retrySearch}>
            {t('common.try_again')}
          </Button>
        </div>
      ) : searchStatus === 'success' && links.length === 0 ? (
        <output
          aria-live="polite"
          className="flex min-h-0 flex-1 items-center justify-center p-4 text-center text-sm text-muted-foreground sm:h-72 sm:flex-none"
        >
          {t('links.no_results')}
        </output>
      ) : searchStatus === 'success' && links.length > 0 ? (
        <div className="min-h-0 flex-1 p-1 sm:h-72 sm:flex-none">
          <VList style={{ height: '100%' }}>
            {links.map((link) => {
              const checked = selectedLinks.includes(link.slug)
              return (
                <button
                  key={link.slug}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => toggleSlug(link.slug)}
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-start text-sm outline-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground"
                >
                  <span className="flex size-4 shrink-0 items-center justify-center">
                    {checked ? <Check className="size-4" aria-hidden="true" /> : null}
                  </span>
                  <span dir="ltr" className="min-w-0 flex-1 truncate rtl:text-right">
                    {link.slug}
                  </span>
                </button>
              )
            })}
          </VList>
        </div>
      ) : null}
    </div>
  )

  if (isDesktop) {
    return (
      <Popover open={isOpen} onOpenChange={handleOpenChange}>
        <PopoverTrigger render={triggerButton} />
        <PopoverContent className="w-72 gap-0 overflow-hidden p-0" align="end">
          {filterPanel}
        </PopoverContent>
      </Popover>
    )
  }

  return (
    <Sheet open={isOpen} onOpenChange={handleOpenChange}>
      <SheetTrigger render={triggerButton} />
      <SheetContent
        side="bottom"
        showCloseButton={false}
        className="gap-0 overscroll-contain rounded-t-xl p-0 pb-[calc(1rem+env(safe-area-inset-bottom))] data-[side=bottom]:h-[70dvh]"
      >
        <SheetHeader className="sr-only">
          <SheetTitle>{t('dashboard.realtime.filter_label')}</SheetTitle>
        </SheetHeader>
        {filterPanel}
      </SheetContent>
    </Sheet>
  )
}
