import type { LinkSortOrder, LinkStatusFilter, SinkLink } from '../api/types'

export type FilterLoadPhase = 'idle' | 'loading' | 'ready' | 'storageNotReady'

export type FilterActivity = 'idle' | 'refreshing' | 'loadingMore'

export interface FilterPageState {
  phase: FilterLoadPhase
  activity: FilterActivity
  links: SinkLink[]
  cursor?: string
  listComplete: boolean
  error: string | null
}

export interface LinksQueryScope {
  sort: LinkSortOrder
  tag?: string
  domain?: string
}

export type FilterPages = Record<LinkStatusFilter, FilterPageState>

export const ALL_FILTERS: readonly LinkStatusFilter[] = ['active', 'expired', 'all']

const EMPTY_PAGE: FilterPageState = {
  phase: 'idle',
  activity: 'idle',
  links: [],
  listComplete: false,
  error: null,
}

export function createEmptyPages(): FilterPages {
  return {
    active: { ...EMPTY_PAGE },
    expired: { ...EMPTY_PAGE },
    all: { ...EMPTY_PAGE },
  }
}

export function mergeDiscoveredDomains(
  prev: readonly string[],
  links: readonly SinkLink[],
): string[] {
  const incoming: string[] = []
  for (const link of links) {
    const domain = link.domain?.trim().toLowerCase()
    if (domain) incoming.push(domain)
  }
  if (incoming.length === 0) return prev as string[]

  const set = new Set(prev)
  let changed = false
  for (const domain of incoming) {
    if (!set.has(domain)) {
      set.add(domain)
      changed = true
    }
  }
  return changed ? Array.from(set).sort() : (prev as string[])
}

export function removeLinkFromPages(prev: FilterPages, link: SinkLink): FilterPages {
  const slugKey = link.slug.trim().toLowerCase()
  const next = { ...prev }
  for (const filter of ALL_FILTERS) {
    next[filter] = {
      ...prev[filter],
      links: prev[filter].links.filter(
        (item) => item.id !== link.id && item.slug.trim().toLowerCase() !== slugKey,
      ),
    }
  }
  return next
}

export function upsertLinkInPages(
  prev: FilterPages,
  link: SinkLink,
  scope: LinksQueryScope,
  insertIntoList: boolean,
  nowSec = Math.floor(Date.now() / 1000),
): FilterPages {
  const slugKey = link.slug.trim().toLowerCase()
  const isExpired = Boolean(link.expiration && link.expiration > 0 && link.expiration <= nowSec)
  const matchesScope =
    (!scope.tag || (link.tags?.includes(scope.tag) ?? false)) &&
    (!scope.domain || link.domain === scope.domain)

  const next = { ...prev }
  for (const filter of ALL_FILTERS) {
    const page = prev[filter]
    if (page.phase !== 'ready') continue
    const idx = page.links.findIndex(
      (item) => item.id === link.id || item.slug.trim().toLowerCase() === slugKey,
    )
    const belongs =
      matchesScope && (filter === 'all' || (filter === 'expired' ? isExpired : !isExpired))

    if (idx >= 0 && belongs) {
      const updated = [...page.links]
      updated[idx] = link
      next[filter] = { ...page, links: updated }
    } else if (idx >= 0 && !belongs) {
      next[filter] = {
        ...page,
        links: page.links.filter(
          (item) => item.id !== link.id && item.slug.trim().toLowerCase() !== slugKey,
        ),
      }
    } else if (idx < 0 && belongs && insertIntoList) {
      const nextList = scope.sort === 'oldest' ? [...page.links, link] : [link, ...page.links]
      next[filter] = { ...page, links: nextList }
    }
  }
  return next
}

export function findCachedLinkById(
  pages: FilterPages,
  detailCache: Record<string, SinkLink>,
  id: string,
): SinkLink | undefined {
  for (const filter of ALL_FILTERS) {
    const found = pages[filter].links.find((l) => l.id === id)
    if (found) return found
  }
  for (const cached of Object.values(detailCache)) {
    if (cached.id === id) return cached
  }
  return undefined
}

export function findCachedLinkBySlug(
  pages: FilterPages,
  detailCache: Record<string, SinkLink>,
  slug: string,
): SinkLink | undefined {
  const clean = slug.trim().toLowerCase()
  for (const filter of ALL_FILTERS) {
    const found = pages[filter].links.find((l) => l.slug.toLowerCase() === clean)
    if (found) return found
  }
  return detailCache[clean]
}
