import { and, eq, exists, gt, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm'
import type { H3Event } from 'nitro/h3'

import { type LinkStatus, UNASSIGNED_OWNER } from '#shared/types/link'
import { normalizeDomain } from '#shared/utils/domain'

import { getRuntimeConfig } from '../../../config/runtime'
import { links, linkTags, tags } from '../../../database/schema'
import { getOwnerScope, type OwnerScope } from '../../../utils/ownership'
import type { LinkPageFilters } from '../pagination'
import { type LinkDatabase, normalizeUrlWithoutQuery } from './rows'

export interface LinkFilterOptions {
  q?: string
  slug?: string
  url?: string
  tag?: string
  domain?: string
  /** Admin-only: restrict to one owner's links, or UNASSIGNED_OWNER. Ignored for non-admins. */
  owner?: string
  status?: LinkStatus
}

export function activeCondition(now = Math.floor(Date.now() / 1000)) {
  return or(isNull(links.effectiveExpiresAt), gt(links.effectiveExpiresAt, now))
}

function statusCondition(status: LinkStatus, now = Math.floor(Date.now() / 1000)) {
  if (status === 'active') return activeCondition(now)
  if (status === 'expired')
    return and(isNotNull(links.effectiveExpiresAt), lte(links.effectiveExpiresAt, now))
  return undefined
}

export function ownerCondition(scope: OwnerScope, owner?: string) {
  if (!scope.admin) return eq(links.ownerEmail, scope.email)
  if (owner === UNASSIGNED_OWNER) return isNull(links.ownerEmail)
  return owner ? eq(links.ownerEmail, owner) : undefined
}

export function normalizeLinkFilters(
  scope: OwnerScope,
  options: LinkFilterOptions,
): Omit<LinkPageFilters, 'sort'> {
  return {
    status: options.status ?? 'active',
    tag: options.tag,
    domain: options.domain ? normalizeDomain(options.domain) : undefined,
    owner: scope.admin && options.owner ? options.owner.toLowerCase() : undefined,
  }
}

export function exactTagCondition(db: LinkDatabase, tag: string | undefined) {
  return tag
    ? exists(
        db
          .select({ linkSlug: linkTags.linkSlug })
          .from(linkTags)
          .where(and(eq(linkTags.linkSlug, links.slug), eq(linkTags.tagName, tag))),
      )
    : undefined
}

export function commonLinkConditions(
  db: LinkDatabase,
  scope: OwnerScope,
  { status, tag, domain, owner }: Omit<LinkPageFilters, 'sort'>,
) {
  return [
    statusCondition(status),
    ownerCondition(scope, owner),
    domain ? eq(links.domain, domain) : undefined,
    exactTagCondition(db, tag),
  ]
}

export function linkFilterCondition(
  db: LinkDatabase,
  options: Omit<LinkFilterOptions, 'q'>,
  event: H3Event,
) {
  const scope = getOwnerScope(event)
  const conditions = commonLinkConditions(db, scope, normalizeLinkFilters(scope, options))
  if (options.slug) {
    const { caseSensitive } = getRuntimeConfig(event)
    const lowerSlug = options.slug.toLowerCase()
    conditions.push(
      caseSensitive || lowerSlug === options.slug
        ? eq(links.slug, options.slug)
        : inArray(links.slug, [lowerSlug, options.slug]),
    )
  }
  if (options.url) conditions.push(eq(links.normalizedUrl, normalizeUrlWithoutQuery(options.url)))
  return and(...conditions)
}

function keywordPattern(keyword: string): string {
  return `%${keyword.toLowerCase().replace(/[!%_]/g, '!$&')}%`
}

export function keywordCondition(keyword: string) {
  const pattern = keywordPattern(keyword)
  return or(
    sql`lower(${links.slug}) like ${pattern} escape '!'`,
    sql`lower(${links.url}) like ${pattern} escape '!'`,
    sql`lower(coalesce(${links.comment}, '')) like ${pattern} escape '!'`,
    sql`exists (select 1 from ${linkTags} where ${linkTags.linkSlug} = ${links.slug} and lower(${linkTags.tagName}) like ${pattern} escape '!')`,
  )
}

export function indexedKeywordSlugs({ q, slug, url, tag }: LinkFilterOptions) {
  if (!q || slug || url || tag) return undefined
  const term = q.toLowerCase()
  // The trigram tokenizer needs three code points. SQLite LIKE stops at a NUL.
  if (Array.from(term).length < 3 || term.includes('\0')) return undefined

  const phrase = `"${term.replaceAll('"', '""')}"`
  const pattern = keywordPattern(q)
  return sql`(
    select link_search_keys.slug from link_search
    join link_search_keys on link_search_keys.id = link_search.rowid
    where link_search match ${phrase}
    union all
    select ${linkTags.linkSlug} from ${tags} cross join ${linkTags}
    where lower(${tags.name}) like ${pattern} escape '!' and ${linkTags.tagName} = ${tags.name}
  )`
}
