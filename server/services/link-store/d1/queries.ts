import { and, asc, count, eq, getTableColumns, gt, inArray, type SQL, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import type { H3Event } from 'nitro/h3'

import type { Link } from '#shared/schemas/link'
import type { LinkOwner, LinkSearchItem, LinkSortBy } from '#shared/types/link'

import { links, linkTags, tags } from '../../../database/schema'
import { getRequestDrizzle, requireD1Database } from '../../../utils/bindings'
import { getOwnerScope } from '../../../utils/ownership'
import type { LinkPageFilters } from '../pagination'
import { encodeLinkCursor, getLinkPage } from '../pagination'
import {
  commonLinkConditions,
  exactTagCondition,
  indexedKeywordSlugs,
  keywordCondition,
  type LinkFilterOptions,
  linkFilterCondition,
  normalizeLinkFilters,
  ownerCondition,
} from './filters'
import { addTagsToLinksFromDatabase, type LinkDatabase, linkTagsColumn, rowToLink } from './rows'

interface ListLinksOptions extends Pick<LinkFilterOptions, 'tag' | 'domain' | 'owner' | 'status'> {
  limit: number
  cursor?: string
  sort?: LinkSortBy
  backfillExpiration?: boolean
  includeOwner?: boolean
}

interface ListLinksResult {
  links: (Link & { ownerEmail?: string | null })[]
  list_complete: boolean
  cursor?: string
}

interface SearchLinksOptions extends LinkFilterOptions {
  limit?: number
}

const listLinkFields = { ...getTableColumns(links), tags: linkTagsColumn }

function tagLinkSlugs(tag: string) {
  return sql`(select ${linkTags.linkSlug} as slug from ${linkTags} where ${linkTags.tagName} = ${tag})`
}

function selectLinkPage(
  db: LinkDatabase,
  options: { source: SQL; filter?: SQL; scanFilter?: SQL; order: SQL[]; limit: number },
) {
  const { source, filter, scanFilter, order, limit } = options
  const threshold = Math.max(512, limit * 4)
  const candidates = db
    .$with('link_candidates', { slug: sql<string>`slug`.as('slug') })
    .as(sql`select slug from ${source} limit ${threshold + 1}`)
  const size = sql<number>`(select count(*) from ${candidates})`
  const selectSlugs = (condition: SQL | undefined) =>
    db
      .select({ slug: links.slug })
      .from(links)
      .where(condition)
      .orderBy(...order)
  const indexed = selectSlugs(and(filter, inArray(links.slug, db.select().from(candidates))))
  const scan = selectSlugs(and(filter, scanFilter))
  // LIMIT 0 skips the unused branch before SQLite reads any links from it.
  const pageSlugs = sql`(
    select slug from (${indexed.getSQL()} limit case when ${size} <= ${threshold} then ${limit} else 0 end)
    union all
    select slug from (${scan.getSQL()} limit case when ${size} > ${threshold} then ${limit} else 0 end)
  )`

  return { candidates, pageFilter: inArray(links.slug, pageSlugs) }
}

export async function d1ListLinks(
  event: H3Event,
  options: ListLinksOptions,
): Promise<ListLinksResult> {
  const db = getRequestDrizzle(event)
  const scope = getOwnerScope(event)
  const filters = {
    sort: options.sort ?? 'newest',
    ...normalizeLinkFilters(scope, options),
  } satisfies LinkPageFilters
  const { condition, order } = getLinkPage(filters, options.cursor)
  const filter = and(...commonLinkConditions(db, scope, { ...filters, tag: undefined }), condition)
  const limit = options.limit + 1
  const tagged = filters.tag
    ? selectLinkPage(db, {
        source: tagLinkSlugs(filters.tag),
        filter,
        scanFilter: exactTagCondition(db, filters.tag),
        order,
        limit,
      })
    : undefined
  const rows = tagged
    ? await db
        .with(tagged.candidates)
        .select(listLinkFields)
        .from(links)
        .where(tagged.pageFilter)
        .orderBy(...order)
    : await db
        .select(listLinkFields)
        .from(links)
        .where(filter)
        .orderBy(...order)
        .limit(limit)
  const hasMore = rows.length > options.limit
  const page = hasMore ? rows.slice(0, options.limit) : rows
  if (options.backfillExpiration) {
    for (const row of page) row.expiration ??= row.effectiveExpiresAt
  }
  const last = page.at(-1)
  const includeOwner = options.includeOwner !== false && scope.admin
  const pageLinks = page.map(rowToLink)
  return {
    links: includeOwner
      ? pageLinks.map((link, index) => ({ ...link, ownerEmail: page[index]!.ownerEmail }))
      : pageLinks,
    list_complete: !hasMore,
    cursor: hasMore && last ? encodeLinkCursor(filters, last) : undefined,
  }
}

export async function* d1IterateAllLinks(env: Cloudflare.Env): AsyncIterable<Link> {
  const db = drizzle(requireD1Database(env))
  let lastSlug: string | undefined

  do {
    const rows = await db
      .select()
      .from(links)
      .where(lastSlug ? gt(links.slug, lastSlug) : undefined)
      .orderBy(asc(links.slug))
      .limit(100)
    if (!rows.length) break

    const pageLinks = rows.map((row) => {
      const link = rowToLink(row)
      if (link.expiration === undefined && row.effectiveExpiresAt !== null)
        link.expiration = row.effectiveExpiresAt
      return link
    })
    await addTagsToLinksFromDatabase(
      db,
      pageLinks,
      pageLinks.map((link) => link.slug),
    )
    for (const link of pageLinks) yield link

    lastSlug = rows.at(-1)?.slug
    if (rows.length < 100) break
  } while (lastSlug)
}

const searchLinkFields = {
  slug: links.slug,
  url: links.normalizedUrl,
  domain: links.domain,
  comment: links.comment,
  tags: linkTagsColumn,
}

export async function d1SearchLinks(
  event: H3Event,
  options: SearchLinksOptions,
): Promise<LinkSearchItem[]> {
  const db = getRequestDrizzle(event)
  const { q, limit, ...filters } = options
  const indexed =
    filters.tag && !filters.slug && !filters.url
      ? tagLinkSlugs(filters.tag)
      : indexedKeywordSlugs(options)
  const filter = and(linkFilterCondition(db, filters, event), q ? keywordCondition(q) : undefined)
  const order = asc(links.slug)
  const page =
    indexed && limit
      ? selectLinkPage(db, { source: indexed, filter, order: [order], limit })
      : undefined
  const rows = page
    ? await db
        .with(page.candidates)
        .select(searchLinkFields)
        .from(links)
        .where(page.pageFilter)
        .orderBy(order)
    : await db
        .select(searchLinkFields)
        .from(links)
        .where(filter)
        .orderBy(order)
        .limit(limit || -1)
  return rows.map((row) => ({
    slug: row.slug,
    url: row.url,
    tags: row.tags,
    ...(row.domain === null ? {} : { domain: row.domain }),
    ...(row.comment === null ? {} : { comment: row.comment }),
  }))
}

export async function d1CountLinks(event: H3Event, options: LinkFilterOptions): Promise<number> {
  const db = getRequestDrizzle(event)
  const { q, ...filters } = options
  const [result] = await db
    .select({ count: count() })
    .from(links)
    .where(and(linkFilterCondition(db, filters, event), q ? keywordCondition(q) : undefined))
  return result?.count ?? 0
}

export async function d1ListTags(event: H3Event): Promise<{ name: string; count: number }[]> {
  return getRequestDrizzle(event)
    .select({ name: tags.name, count: count(linkTags.linkSlug) })
    .from(tags)
    .innerJoin(linkTags, eq(linkTags.tagName, tags.name))
    .innerJoin(links, eq(links.slug, linkTags.linkSlug))
    .where(ownerCondition(getOwnerScope(event)))
    .groupBy(tags.name)
    .orderBy(asc(tags.name))
}

/** Distinct owners with link counts, including an unassigned (null-owner) bucket. Admin-only; callers must gate access. */
export async function d1ListOwners(event: H3Event): Promise<LinkOwner[]> {
  return getRequestDrizzle(event)
    .select({ email: links.ownerEmail, count: count() })
    .from(links)
    .groupBy(links.ownerEmail)
    .orderBy(asc(links.ownerEmail))
}
