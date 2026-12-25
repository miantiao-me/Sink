import { Search, X } from 'lucide-react'

import type { LinkSortBy, LinkStatus } from '#shared/types/link'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectValue } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsTrigger } from '@/components/ui/tabs'
import { CompactSelectTrigger, CompactTabsList } from '~/components/ExtensionControls'
import { ExtensionInput } from '~/components/ExtensionInput'
import type { TagCount } from '~/lib/client'
import type { MessageKey, Translator } from '~/lib/i18n'

const ALL_TAGS_VALUE = '__all__'

const SORT_LABEL_KEYS: Record<LinkSortBy, MessageKey> = {
  newest: 'sidepanel.sort.newest',
  oldest: 'sidepanel.sort.oldest',
  az: 'sidepanel.sort.az',
  za: 'sidepanel.sort.za',
}

interface SidePanelFiltersProps {
  searchText: string
  onSearchChange: (value: string) => void
  status: LinkStatus
  onStatusChange: (status: LinkStatus) => void
  sort: LinkSortBy
  onSortChange: (sort: LinkSortBy) => void
  tag: string
  onTagChange: (tag: string) => void
  availableTags: TagCount[] | undefined
  isSearching: boolean
  t: Translator
}

export function SidePanelFilters({
  searchText,
  onSearchChange,
  status,
  onStatusChange,
  sort,
  onSortChange,
  tag,
  onTagChange,
  availableTags,
  isSearching,
  t,
}: SidePanelFiltersProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="relative">
        <Search
          className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <ExtensionInput
          type="search"
          density="compact"
          value={searchText}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder={t('sidepanel.search_placeholder')}
          aria-label={t('sidepanel.search_placeholder')}
          className="pr-7 pl-8"
        />
        {searchText ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-xs"
            aria-label={t('sidepanel.clear_search')}
            className="absolute top-1/2 right-1 -translate-y-1/2"
            onClick={() => onSearchChange('')}
          >
            <X className="size-3" aria-hidden="true" />
          </Button>
        ) : null}
      </div>

      <div className="flex flex-col gap-2 min-[520px]:flex-row min-[520px]:justify-between">
        <Tabs
          value={status}
          onValueChange={(value) => {
            if (value) onStatusChange(value as LinkStatus)
          }}
        >
          <CompactTabsList className="w-full" aria-label={t('sidepanel.title')}>
            <TabsTrigger value="active" className="min-w-0 flex-auto px-2 text-xs">
              {t('common.active')}
            </TabsTrigger>
            <TabsTrigger value="expired" className="min-w-0 flex-auto px-2 text-xs">
              {t('common.expired')}
            </TabsTrigger>
            <TabsTrigger value="all" className="min-w-0 flex-auto px-2 text-xs">
              {t('common.all')}
            </TabsTrigger>
          </CompactTabsList>
        </Tabs>

        <div className="flex min-h-7 min-w-0 items-center justify-end gap-2">
          {!availableTags ? (
            <Skeleton className="h-7 flex-1 min-[520px]:w-32 min-[520px]:flex-none" />
          ) : availableTags.length > 0 ? (
            <Select
              value={tag || ALL_TAGS_VALUE}
              onValueChange={(value) =>
                onTagChange(!value || value === ALL_TAGS_VALUE ? '' : value)
              }
            >
              <CompactSelectTrigger className="min-w-0 flex-1 min-[520px]:w-32 min-[520px]:flex-none">
                <SelectValue>
                  <span className="truncate">{tag ? `#${tag}` : t('common.all')}</span>
                </SelectValue>
              </CompactSelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_TAGS_VALUE}>{t('common.all')}</SelectItem>
                {availableTags.map((item) => (
                  <SelectItem key={item.name} value={item.name}>
                    <span className="flex w-full items-center justify-between gap-3">
                      <span className="truncate">#{item.name}</span>
                      {item.count > 0 ? (
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          {item.count}
                        </span>
                      ) : null}
                    </span>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          <Select
            disabled={isSearching}
            value={sort}
            onValueChange={(value) => {
              if (value) onSortChange(value as LinkSortBy)
            }}
          >
            <CompactSelectTrigger className="min-w-0 flex-1 min-[520px]:w-32 min-[520px]:flex-none">
              <SelectValue>
                <span className="truncate">{t(SORT_LABEL_KEYS[sort])}</span>
              </SelectValue>
            </CompactSelectTrigger>
            <SelectContent>
              <SelectItem value="newest">{t('sidepanel.sort.newest')}</SelectItem>
              <SelectItem value="oldest">{t('sidepanel.sort.oldest')}</SelectItem>
              <SelectItem value="az">{t('sidepanel.sort.az')}</SelectItem>
              <SelectItem value="za">{t('sidepanel.sort.za')}</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>
    </div>
  )
}
