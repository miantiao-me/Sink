import { and, asc, count, eq, gt } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import type { H3Event } from 'nitro/h3'

import type { Link } from '#shared/schemas/link'
import type { LinkOwner, LinkSearchItem } from '#shared/types/link'

import { links, linkTags, tags } from '../../../database/schema'
import { getRequestDrizzle, requireD1Database } from '../../../utils/bindings'
import { getOwnerScope } from '../../../utils/ownership'
import type { LinkPageFilters } from '../pagination'
import { encodeLinkCursor, getLinkPage } from '../pagination'
import {
  addTagsToLinksFromDatabase,
  commonLinkConditions,
  type LinkFilterOptions,
  linkFilterCondition,
  type ListLinksOptions,
  type ListLinksResult,
  normalizeLinkFilters,
  ownerCondition,
  rowsToLinks,
  rowToLink,
  type SearchLinksOptions,
} from './shared'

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
  const rows = await db
    .select()
    .from(links)
    .where(and(...commonLinkConditions(db, scope, filters), condition))
    .orderBy(...order)
    .limit(options.limit + 1)
  const hasMore = rows.length > options.limit
  const page = hasMore ? rows.slice(0, options.limit) : rows
  if (options.backfillExpiration) {
    for (const row of page) row.expiration ??= row.effectiveExpiresAt
  }
  const last = page.at(-1)
  const includeOwner = options.includeOwner !== false && scope.admin
  const pageLinks = await rowsToLinks(db, page)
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

export async function d1SearchLinks(
  event: H3Event,
  options: SearchLinksOptions,
): Promise<LinkSearchItem[]> {
  const db = getRequestDrizzle(event)
  let query = db
    .select({
      slug: links.slug,
      url: links.normalizedUrl,
      domain: links.domain,
      comment: links.comment,
    })
    .from(links)
    .where(linkFilterCondition(db, options, event))
    .orderBy(asc(links.slug))
    .$dynamic()
  if (options.limit) query = query.limit(options.limit)
  const rows = await query
  const result = rows.map((row) => ({
    slug: row.slug,
    url: row.url,
    tags: [] as string[],
    ...(row.domain === null ? {} : { domain: row.domain }),
    ...(row.comment === null ? {} : { comment: row.comment }),
  }))
  return addTagsToLinksFromDatabase(
    db,
    result,
    result.map((link) => link.slug),
  )
}

export async function d1CountLinks(event: H3Event, options: LinkFilterOptions): Promise<number> {
  const db = getRequestDrizzle(event)
  const [result] = await db
    .select({ count: count() })
    .from(links)
    .where(linkFilterCondition(db, options, event))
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
