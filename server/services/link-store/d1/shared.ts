import { and, asc, eq, exists, gt, inArray, isNotNull, isNull, lte, or, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit/array'
import type { H3Event } from 'nitro/h3'

import type { Link } from '#shared/schemas/link'
import type { LinkSortBy, LinkStatus } from '#shared/types/link'
import { UNASSIGNED_OWNER } from '#shared/types/link'
import { normalizeDomain } from '#shared/utils/domain'
import { stripUrlQuery } from '#shared/utils/link-search'

import { getRuntimeConfig } from '../../../config/runtime'
import { links, linkTags, tags } from '../../../database/schema'
import type { getRequestDrizzle } from '../../../utils/bindings'
import type { OwnerScope } from '../../../utils/ownership'
import { getOwnerScope } from '../../../utils/ownership'
import { getExpiration } from '../../../utils/time'
import type { LinkPageFilters } from '../pagination'

export type LinkRow = typeof links.$inferSelect

export type LinkDatabase = ReturnType<typeof getRequestDrizzle>

export type ExpectedLinkVersion = Pick<Link, 'id' | 'updatedAt'>

export interface ListLinksOptions extends Pick<
  LinkFilterOptions,
  'tag' | 'domain' | 'owner' | 'status'
> {
  limit: number
  cursor?: string
  sort?: LinkSortBy
  backfillExpiration?: boolean
  includeOwner?: boolean
}

export interface ListLinksResult {
  links: (Link & { ownerEmail?: string | null })[]
  list_complete: boolean
  cursor?: string
}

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

export interface SearchLinksOptions extends LinkFilterOptions {
  limit?: number
}

const OPTIONAL_LINK_FIELDS = [
  'domain',
  'comment',
  'expiration',
  'title',
  'description',
  'image',
  'favicon',
  'apple',
  'google',
  'cloaking',
  'redirectWithQuery',
  'disableOg',
  'proxy',
  'password',
  'unsafe',
  'geo',
] as const

export function normalizeUrlWithoutQuery(url: string): string {
  return stripUrlQuery(url) ?? url
}

export function activeCondition(now = Math.floor(Date.now() / 1000)) {
  return or(isNull(links.effectiveExpiresAt), gt(links.effectiveExpiresAt, now))
}

export function statusCondition(status: LinkStatus, now = Math.floor(Date.now() / 1000)) {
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

export const linkTagsColumn = sql<string[]>`(
  select json_group_array(${linkTags.tagName} order by ${linkTags.tagName})
  from ${linkTags} where ${linkTags.linkSlug} = ${links.slug}
)`.mapWith((value: string) => JSON.parse(value) as string[])

export function rowToLink(row: LinkRow & { tags?: string[] }): Link {
  const link: Link = {
    id: row.id,
    url: row.url,
    slug: row.slug,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    tags: row.tags ?? [],
  }

  for (const field of OPTIONAL_LINK_FIELDS) {
    const value = row[field]
    if (value !== null) Object.assign(link, { [field]: value })
  }

  return link
}

export async function addTagsToLinksFromDatabase<T extends { slug: string; tags: string[] }>(
  db: LinkDatabase,
  result: T[],
  slugs: string[],
): Promise<T[]> {
  const bySlug = new Map(result.map((link) => [link.slug, link]))
  for (const slugBatch of chunk(slugs, 90)) {
    const rows = await db
      .select({ slug: linkTags.linkSlug, tag: linkTags.tagName })
      .from(linkTags)
      .where(inArray(linkTags.linkSlug, slugBatch))
      .orderBy(asc(linkTags.tagName))
    for (const row of rows) bySlug.get(row.slug)?.tags.push(row.tag)
  }
  return result
}

export async function rowsToLinks(db: LinkDatabase, rows: LinkRow[]): Promise<Link[]> {
  const result = rows.map(rowToLink)
  return addTagsToLinksFromDatabase(
    db,
    result,
    result.map((link) => link.slug),
  )
}

export function buildD1LinkValues(event: H3Event, link: Link, effectiveExpiresAt?: number | null) {
  return {
    slug: link.slug,
    id: link.id,
    url: link.url,
    domain: link.domain ?? null,
    comment: link.comment ?? null,
    createdAt: link.createdAt,
    updatedAt: link.updatedAt,
    expiration: link.expiration ?? null,
    title: link.title ?? null,
    description: link.description ?? null,
    image: link.image ?? null,
    favicon: link.favicon ?? null,
    apple: link.apple ?? null,
    google: link.google ?? null,
    cloaking: link.cloaking ?? null,
    redirectWithQuery: link.redirectWithQuery ?? null,
    disableOg: link.disableOg ?? null,
    proxy: link.proxy ?? null,
    password: link.password ?? null,
    unsafe: link.unsafe ?? null,
    geo: link.geo ?? null,
    normalizedUrl: normalizeUrlWithoutQuery(link.url),
    effectiveExpiresAt:
      effectiveExpiresAt === undefined
        ? (getExpiration(event, link.expiration) ?? null)
        : effectiveExpiresAt,
  }
}
