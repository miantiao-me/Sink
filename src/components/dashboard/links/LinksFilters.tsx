import { useQuery } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import type { LinkOwner } from '#shared/types/link'
import { UNASSIGNED_OWNER } from '#shared/types/link'
import { DomainFilter } from '@/components/dashboard/DomainFilter'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { TabsList, TabsTrigger } from '@/components/ui/tabs'
import { apiFetch } from '@/lib/api'
import { useAuthStore } from '@/stores/useAuthStore'
import { useLinksStore } from '@/stores/useLinksStore'

import { LinksSort } from './Sort'

interface TagCount {
  name: string
  count: number
}

const ALL_TAGS_VALUE = '__sink_all_tags__'
const ALL_OWNERS_VALUE = '__sink_all_owners__'

export function LinksFilters({ enabled }: { enabled: boolean }) {
  const { t } = useTranslation()
  const isAdmin = useAuthStore((state) => state.isAdmin)
  const accessEnabled = useAuthStore((state) => state.accessEnabled)
  const domain = useLinksStore((state) => state.domain)
  const tag = useLinksStore((state) => state.tag)
  const owner = useLinksStore((state) => state.owner)
  const revision = useLinksStore((state) => state.revision)
  const setDomain = useLinksStore((state) => state.setDomain)
  const setTag = useLinksStore((state) => state.setTag)
  const setOwner = useLinksStore((state) => state.setOwner)

  const showOwnerFilter = isAdmin && (accessEnabled || Boolean(owner))

  const tagsQuery = useQuery({
    enabled,
    queryKey: ['link-tags', revision],
    queryFn: () => apiFetch<TagCount[]>('/api/link/tags'),
  })

  const ownersQuery = useQuery({
    queryKey: ['link-owners', revision],
    enabled: enabled && showOwnerFilter,
    queryFn: () => apiFetch<LinkOwner[]>('/api/link/owners'),
  })

  useEffect(() => {
    if (tag && tagsQuery.data && !tagsQuery.data.some((item) => item.name === tag)) setTag('')
  }, [tag, tagsQuery.data, setTag])

  const ownerLabel = (email: string | null) => email ?? t('links.owner.unassigned')
  const selectedOwnerLabel = !owner
    ? t('links.filters.all_owners')
    : owner === UNASSIGNED_OWNER
      ? t('links.owner.unassigned')
      : owner

  return (
    <section
      inert={!enabled}
      className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between"
      aria-label={t('links.filters.aria_label')}
    >
      <div className="flex min-w-0 items-center gap-2">
        <TabsList aria-label={t('links.filters.status_label')}>
          <TabsTrigger value="active">{t('links.filters.active')}</TabsTrigger>
          <TabsTrigger value="expired">{t('links.filters.expired')}</TabsTrigger>
        </TabsList>
      </div>

      <div className="flex min-w-0 flex-wrap items-center gap-2 md:ml-auto">
        <LinksSort />
        <DomainFilter
          value={domain || undefined}
          onChange={(next) => setDomain(next ?? '')}
          ariaLabel={t('links.filters.domain_label')}
          allLabel={t('links.filters.all_domains')}
          triggerClass="min-w-0 flex-1 md:w-48 md:flex-none"
        />

        <Select
          value={tag || ALL_TAGS_VALUE}
          disabled={tagsQuery.isPending}
          onValueChange={(next) =>
            setTag(typeof next === 'string' && next !== ALL_TAGS_VALUE ? next : '')
          }
        >
          <SelectTrigger
            className="min-w-0 flex-1 md:w-56 md:flex-none"
            aria-label={t('links.filters.tag_label')}
          >
            <SelectValue>
              <span className="truncate">{tag || t('links.filters.all_tags')}</span>
            </SelectValue>
            {tagsQuery.isPending ? (
              <>
                <LoaderCircle
                  className="size-4 shrink-0 motion-safe:animate-spin"
                  aria-hidden="true"
                />
                <span className="sr-only">{t('links.filters.tags_loading')}</span>
              </>
            ) : null}
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_TAGS_VALUE}>{t('links.filters.all_tags')}</SelectItem>
            {(tagsQuery.data ?? []).map((item) => (
              <SelectItem key={item.name} value={item.name}>
                <span className="flex w-full items-center justify-between gap-4">
                  <span className="truncate">{item.name}</span>
                  <span className="text-xs text-muted-foreground tabular-nums">{item.count}</span>
                </span>
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {showOwnerFilter ? (
          <Select
            value={owner || ALL_OWNERS_VALUE}
            disabled={ownersQuery.isPending}
            onValueChange={(next) =>
              setOwner(typeof next === 'string' && next !== ALL_OWNERS_VALUE ? next : '')
            }
          >
            <SelectTrigger
              className="min-w-0 flex-1 md:w-56 md:flex-none"
              aria-label={t('links.filters.owner_label')}
            >
              <SelectValue>
                <span className="truncate">{selectedOwnerLabel}</span>
              </SelectValue>
              {ownersQuery.isPending ? (
                <>
                  <LoaderCircle
                    className="size-4 shrink-0 motion-safe:animate-spin"
                    aria-hidden="true"
                  />
                  <span className="sr-only">{t('links.filters.owners_loading')}</span>
                </>
              ) : null}
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL_OWNERS_VALUE}>{t('links.filters.all_owners')}</SelectItem>
              {(ownersQuery.data ?? []).map((item) => (
                <SelectItem
                  key={item.email ?? UNASSIGNED_OWNER}
                  value={item.email ?? UNASSIGNED_OWNER}
                >
                  <span className="flex w-full items-center justify-between gap-4">
                    <span className="truncate">{ownerLabel(item.email)}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">{item.count}</span>
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        ) : null}

        {tagsQuery.isError ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full md:w-auto"
            onClick={() => {
              void tagsQuery.refetch()
            }}
          >
            {t('common.try_again')}
          </Button>
        ) : null}

        {showOwnerFilter && ownersQuery.isError ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="w-full md:w-auto"
            onClick={() => {
              void ownersQuery.refetch()
            }}
          >
            {t('common.try_again')}
          </Button>
        ) : null}
      </div>

      {tagsQuery.isError ? (
        <p className="text-xs text-destructive sm:sr-only" role="alert">
          {t('links.filters.tags_failed')}
        </p>
      ) : null}
      {showOwnerFilter && ownersQuery.isError ? (
        <p className="text-xs text-destructive sm:sr-only" role="alert">
          {t('links.filters.owners_failed')}
        </p>
      ) : null}
    </section>
  )
}
