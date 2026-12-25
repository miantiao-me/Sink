import { parseURL, stringifyParsedURL } from 'ufo'

import { MAX_SLUG_LENGTH } from '../config/link-defaults'
import type { LinkSearchItem } from '../types/link'
import { normalizeDomain } from './domain'

export const LINK_SEARCH_KEYWORD_MAX_BYTES = 48
export { MAX_SLUG_LENGTH } from '../config/link-defaults'
const MAX_GET_URL_LENGTH = 2048

const textEncoder = new TextEncoder()

export type LinkSearchSelector = { slug: string } | { url: string } | { q: string }

export interface LinkSearchResolverOptions {
  hosts: Iterable<string>
  slugRegex: RegExp
  reserveSlug?: Iterable<string>
}

export function isWithinLinkSearchKeywordLimit(value: string): boolean {
  const escaped = value.trim().toLowerCase().replace(/[!%_]/g, '!$&')
  return textEncoder.encode(escaped).length <= LINK_SEARCH_KEYWORD_MAX_BYTES
}

export function stripUrlQuery(url: string): string | undefined {
  const trimmed = url.trim()
  if (!trimmed) return undefined

  try {
    if (!new URL(trimmed).protocol) return undefined
  } catch {
    return undefined
  }

  return stringifyParsedURL({ ...parseURL(trimmed), search: '' })
}

function parseHttpUrl(value: string, allowImplicitScheme: boolean): URL | undefined {
  if (!value || /\s/.test(value)) return undefined

  const hasScheme = value.includes('://')
  if (!hasScheme && (!allowImplicitScheme || !/^[^/?#]+\//.test(value))) return undefined

  try {
    const parsed = new URL(hasScheme ? value : `https://${value}`)
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed : undefined
  } catch {
    return undefined
  }
}

export function createLinkSearchResolver(options: LinkSearchResolverOptions) {
  const ownHosts = new Set<string>()
  for (const host of options.hosts) {
    const normalized = normalizeDomain(host)
    if (normalized) ownHosts.add(normalized)
  }

  const reserved = new Set(Array.from(options.reserveSlug ?? [], (item) => item.toLowerCase()))
  const slugPattern = new RegExp(
    options.slugRegex.source,
    options.slugRegex.flags.replace(/[gy]/g, ''),
  )

  function isSearchableSlug(slug: string): boolean {
    return (
      slug.length > 0 &&
      slug.length <= MAX_SLUG_LENGTH &&
      !reserved.has(slug.toLowerCase()) &&
      slugPattern.test(slug)
    )
  }

  function extractOwnShortLinkSlug(query: string): string | undefined {
    const parsed = parseHttpUrl(query, true)
    if (!parsed || parsed.username || parsed.password) return undefined
    if (!ownHosts.has(parsed.host.toLowerCase())) return undefined

    const slug = parsed.pathname.replace(/^\/+|\/+$/g, '')
    return isSearchableSlug(slug) ? slug : undefined
  }

  return function resolveLinkSearchSelector(rawQuery: string): LinkSearchSelector | undefined {
    const query = rawQuery.trim()
    if (!query) return undefined

    const ownSlug = extractOwnShortLinkSlug(query)
    if (ownSlug) return { slug: ownSlug }

    if (isWithinLinkSearchKeywordLimit(query)) return { q: query }

    if (isSearchableSlug(query)) return { slug: query }

    if (query.length <= MAX_GET_URL_LENGTH && parseHttpUrl(query, false)) return { url: query }

    return { q: query }
  }
}

export function matchesLinkSearchSelector(
  link: Pick<LinkSearchItem, 'slug' | 'url' | 'comment' | 'tags'>,
  selector: LinkSearchSelector | undefined,
): boolean {
  if (!selector) return false

  if ('slug' in selector) return link.slug.toLowerCase() === selector.slug.toLowerCase()

  if ('url' in selector) {
    const targetUrl = stripUrlQuery(selector.url) ?? selector.url
    const linkUrl = stripUrlQuery(link.url) ?? link.url
    return linkUrl === targetUrl
  }

  const normalizedQuery = selector.q.toLocaleLowerCase()
  return (
    Boolean(normalizedQuery) &&
    [link.slug, link.url, link.comment, ...(link.tags ?? [])].some((value) =>
      value?.toLocaleLowerCase().includes(normalizedQuery),
    )
  )
}
