import {
  and,
  asc,
  count,
  eq,
  exists,
  gt,
  inArray,
  isNotNull,
  isNull,
  lte,
  or,
  sql,
} from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import { drizzle } from 'drizzle-orm/d1'
import type { H3Event } from 'nitro/h3'
import { parseURL, stringifyParsedURL } from 'ufo'

import type { Link } from '#shared/schemas/link'
import type { LinkOwner, LinkSearchItem, LinkSortBy, LinkStatus } from '#shared/types/link'
import { UNASSIGNED_OWNER } from '#shared/types/link'
import { normalizeDomain } from '#shared/utils/domain'

import { getRuntimeConfig } from '../../config/runtime'
import { links, linkTags, linkTombstones, tags } from '../../database/schema'
import { requireCloudflareEnv, requireD1Database } from '../../utils/bindings'
import type { OwnerScope } from '../../utils/ownership'
import { canAccessLink, getOwnerScope, ownerEmailForNewLink } from '../../utils/ownership'
import { getExpiration } from '../../utils/time'
import type { LinkPageFilters } from './pagination'
import { encodeLinkCursor, getLinkPage } from './pagination'

type LinkRow = typeof links.$inferSelect

type LinkDatabase = ReturnType<typeof getDatabase>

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

function withoutQuery(url: string): string {
  const parsed = parseURL(url)
  return stringifyParsedURL({ ...parsed, search: '' })
}

function getDatabase(event: H3Event) {
  return drizzle(requireD1Database(requireCloudflareEnv(event)))
}

function activeCondition(now = Math.floor(Date.now() / 1000)) {
  return or(isNull(links.effectiveExpiresAt), gt(links.effectiveExpiresAt, now))
}

function statusCondition(status: LinkStatus, now = Math.floor(Date.now() / 1000)) {
  if (status === 'active') return activeCondition(now)
  if (status === 'expired')
    return and(isNotNull(links.effectiveExpiresAt), lte(links.effectiveExpiresAt, now))
  return undefined
}

function ownerCondition(scope: OwnerScope, owner?: string) {
  if (!scope.admin) return eq(links.ownerEmail, scope.email)
  if (owner === UNASSIGNED_OWNER) return isNull(links.ownerEmail)
  return owner ? eq(links.ownerEmail, owner) : undefined
}

function normalizeLinkFilters(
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

function commonLinkConditions(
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

function exactTagCondition(db: LinkDatabase, tag: string | undefined) {
  return tag
    ? exists(
        db
          .select({ linkSlug: linkTags.linkSlug })
          .from(linkTags)
          .where(and(eq(linkTags.linkSlug, links.slug), eq(linkTags.tagName, tag))),
      )
    : undefined
}

function rowToLink(row: LinkRow): Link {
  const link: Link = {
    id: row.id,
    url: row.url,
    slug: row.slug,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    tags: [],
  }
  const optionalFields = [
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

  for (const field of optionalFields) {
    const value = row[field]
    if (value !== null) Object.assign(link, { [field]: value })
  }

  return link
}

async function addTagsToLinksFromDatabase<T extends { slug: string; tags: string[] }>(
  db: ReturnType<typeof getDatabase>,
  result: T[],
  slugs: string[],
): Promise<T[]> {
  const bySlug = new Map(result.map((link) => [link.slug, link]))
  for (let offset = 0; offset < slugs.length; offset += 90) {
    const rows = await db
      .select({ slug: linkTags.linkSlug, tag: linkTags.tagName })
      .from(linkTags)
      .where(inArray(linkTags.linkSlug, slugs.slice(offset, offset + 90)))
      .orderBy(asc(linkTags.tagName))
    for (const row of rows) bySlug.get(row.slug)?.tags.push(row.tag)
  }
  return result
}

async function rowsToLinks(event: H3Event, rows: LinkRow[]): Promise<Link[]> {
  const result = rows.map(rowToLink)
  return await addTagsToLinksFromDatabase(
    getDatabase(event),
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
    normalizedUrl: withoutQuery(link.url),
    effectiveExpiresAt:
      effectiveExpiresAt === undefined
        ? (getExpiration(event, link.expiration) ?? null)
        : effectiveExpiresAt,
  }
}

/** Not owner-gated: backs public redirect resolution and create/upsert conflict detection. */
export async function d1GetActiveLink(
  event: H3Event,
  slug: string,
): Promise<{ link: Link; effectiveExpiresAt: number | null; ownerEmail: string | null } | null> {
  const rows = await getDatabase(event)
    .select()
    .from(links)
    .where(and(eq(links.slug, slug), activeCondition()))
    .limit(1)
  const row = rows[0]
  if (!row) return null
  const [link] = await rowsToLinks(event, [row])
  return link
    ? { link, effectiveExpiresAt: row.effectiveExpiresAt, ownerEmail: row.ownerEmail }
    : null
}

/** Owner-gated: returns null (as if not found) for a link the caller cannot access, unless admin. */
export async function d1GetAnyLink(event: H3Event, slug: string): Promise<Link | null> {
  const rows = await getDatabase(event).select().from(links).where(eq(links.slug, slug)).limit(1)
  const row = rows[0]
  if (!row || !canAccessLink(event, row)) return null
  return (await rowsToLinks(event, [row]))[0] ?? null
}

export async function d1GetLinkOwner(
  event: H3Event,
  slug: string,
): Promise<{ exists: boolean; ownerEmail: string | null }> {
  const rows = await getDatabase(event)
    .select({ ownerEmail: links.ownerEmail })
    .from(links)
    .where(eq(links.slug, slug))
    .limit(1)
  const row = rows[0]
  return row ? { exists: true, ownerEmail: row.ownerEmail } : { exists: false, ownerEmail: null }
}

/** Owner-gated: returns a null link (as if not found) for a link the caller cannot access, unless admin. */
export async function d1GetLinkWithMetadata(
  event: H3Event,
  slug: string,
): Promise<{ link: Link | null; metadata: Record<string, unknown> | null }> {
  const rows = await getDatabase(event).select().from(links).where(eq(links.slug, slug)).limit(1)
  const row = rows[0]
  const link =
    row && canAccessLink(event, row) ? ((await rowsToLinks(event, [row]))[0] ?? null) : null
  const isAdminCaller = getOwnerScope(event).admin
  return {
    link,
    metadata:
      row && link
        ? {
            expiration: row.effectiveExpiresAt ?? undefined,
            url: withoutQuery(link.url),
            comment: link.comment,
            ...(isAdminCaller ? { ownerEmail: row.ownerEmail } : {}),
          }
        : null,
  }
}

export async function d1HasActiveLinkVersion(event: H3Event, link: Link): Promise<boolean> {
  const rows = await getDatabase(event)
    .select({ id: links.id })
    .from(links)
    .where(
      and(
        eq(links.slug, link.slug),
        eq(links.id, link.id),
        eq(links.updatedAt, link.updatedAt),
        activeCondition(),
      ),
    )
    .limit(1)
  return rows.length > 0
}

export async function d1GetActiveLinkVersions(
  event: H3Event,
  expectedLinks: Link[],
): Promise<Set<string>> {
  if (!expectedLinks.length) return new Set()

  const rows = await getDatabase(event)
    .select({ slug: links.slug })
    .from(links)
    .where(
      and(
        activeCondition(),
        or(
          ...expectedLinks.map((link) =>
            and(
              eq(links.slug, link.slug),
              eq(links.id, link.id),
              eq(links.updatedAt, link.updatedAt),
            ),
          ),
        ),
      ),
    )
  return new Set(rows.map((row) => row.slug))
}

export async function d1CreateLink(
  event: H3Event,
  link: Link,
): Promise<{ created: boolean; effectiveExpiresAt: number | null }> {
  const db = getDatabase(event)
  const { statements, effectiveExpiresAt } = buildCreateLinkStatements(event, db, link)
  const [created] = await db.batch(statements)
  return { created: (created as { slug: string }[]).length > 0, effectiveExpiresAt }
}

function buildCreateLinkStatements(
  event: H3Event,
  db: LinkDatabase,
  link: Link,
): {
  statements: [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]
  effectiveExpiresAt: number | null
} {
  const now = Math.floor(Date.now() / 1000)
  const scope = getOwnerScope(event)
  const values = buildD1LinkValues(event, link)
  const effectiveExpiresAt = values.effectiveExpiresAt
  const pendingValues = {
    ...values,
    effectiveExpiresAt: 0,
    ownerEmail: ownerEmailForNewLink(event),
  }
  const pendingLink = and(eq(links.slug, link.slug), eq(links.effectiveExpiresAt, 0))
  const insert = db
    .insert(links)
    .values(pendingValues)
    .onConflictDoUpdate({
      target: links.slug,
      set: pendingValues,
      setWhere: and(
        isNotNull(links.effectiveExpiresAt),
        lte(links.effectiveExpiresAt, now),
        ownerCondition(scope),
      ),
    })
    .returning({ slug: links.slug })
  const clearTombstone = db
    .delete(linkTombstones)
    .where(
      and(
        eq(linkTombstones.slug, link.slug),
        exists(db.select({ slug: links.slug }).from(links).where(pendingLink)),
      ),
    )
  const tagInserts = link.tags.map((tag) =>
    db
      .insert(tags)
      .select(
        db
          .select({ name: sql<string>`${tag}`.as('name') })
          .from(links)
          .where(pendingLink),
      )
      .onConflictDoNothing(),
  )
  const clearTags = db
    .delete(linkTags)
    .where(
      and(
        eq(linkTags.linkSlug, link.slug),
        exists(db.select({ slug: links.slug }).from(links).where(pendingLink)),
      ),
    )
  const associationInserts = link.tags.map((tag) =>
    db
      .insert(linkTags)
      .select(
        db
          .select({ linkSlug: links.slug, tagName: sql<string>`${tag}`.as('tag_name') })
          .from(links)
          .where(pendingLink),
      )
      .onConflictDoNothing(),
  )
  const finalize = db.update(links).set({ effectiveExpiresAt }).where(pendingLink)
  return {
    statements: [insert, clearTombstone, clearTags, ...tagInserts, ...associationInserts, finalize],
    effectiveExpiresAt,
  }
}

export async function d1CreateLinks(
  event: H3Event,
  importedLinks: Link[],
): Promise<{ created: boolean; effectiveExpiresAt: number | null }[]> {
  if (!importedLinks.length) return []

  const db = getDatabase(event)
  const batches = importedLinks.map((link) => buildCreateLinkStatements(event, db, link))
  const insertIndexes: number[] = []
  let statementCount = 0
  const statements = batches.flatMap((batch) => {
    insertIndexes.push(statementCount)
    statementCount += batch.statements.length
    return batch.statements
  })
  const results = await db.batch(statements as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])
  return batches.map((batch, index) => ({
    created: (results[insertIndexes[index]!] as { slug: string }[]).length > 0,
    effectiveExpiresAt: batch.effectiveExpiresAt,
  }))
}

export async function d1UpdateLink(
  event: H3Event,
  link: Link,
  expected?: ExpectedLinkVersion,
): Promise<{ updated: boolean; effectiveExpiresAt: number | null }> {
  const values = buildD1LinkValues(event, link)
  const db = getDatabase(event)
  const currentVersion = and(
    eq(links.slug, link.slug),
    ownerCondition(getOwnerScope(event)),
    expected ? eq(links.id, expected.id) : undefined,
    expected ? eq(links.updatedAt, expected.updatedAt) : undefined,
  )
  const update = db.update(links).set(values).where(currentVersion).returning({ slug: links.slug })
  const clearTags = db
    .delete(linkTags)
    .where(
      and(
        eq(linkTags.linkSlug, link.slug),
        exists(db.select({ slug: links.slug }).from(links).where(currentVersion)),
      ),
    )
  const tagInserts = link.tags.map((tag) =>
    db.insert(tags).values({ name: tag }).onConflictDoNothing(),
  )
  const associationInserts = link.tags.map((tag) =>
    db
      .insert(linkTags)
      .select(
        db
          .select({ linkSlug: links.slug, tagName: sql<string>`${tag}`.as('tag_name') })
          .from(links)
          .where(currentVersion),
      )
      .onConflictDoNothing(),
  )
  const results = await db.batch([clearTags, ...tagInserts, ...associationInserts, update])
  const updated = results.at(-1) as { slug: string }[]
  return { updated: updated.length > 0, effectiveExpiresAt: values.effectiveExpiresAt }
}

export async function d1SetLinkOwner(
  event: H3Event,
  slug: string,
  ownerEmail: string | null,
): Promise<boolean> {
  const db = getDatabase(event)
  const updated = await db
    .update(links)
    .set({ ownerEmail })
    .where(eq(links.slug, slug))
    .returning({ slug: links.slug })
  return updated.length > 0
}

export async function d1DeleteLink(event: H3Event, slug: string): Promise<boolean> {
  const db = getDatabase(event)
  const deletedAt = Math.floor(Date.now() / 1000)
  const target = and(eq(links.slug, slug), ownerCondition(getOwnerScope(event)))
  const [, deleted] = await db.batch([
    db
      .insert(linkTombstones)
      .select(
        db
          .select({ slug: links.slug, deletedAt: sql<number>`${deletedAt}`.as('deleted_at') })
          .from(links)
          .where(target),
      )
      .onConflictDoUpdate({ target: linkTombstones.slug, set: { deletedAt } }),
    db.delete(links).where(target).returning({ slug: links.slug }),
  ])
  return deleted.length > 0
}

export async function d1ListLinks(
  event: H3Event,
  options: ListLinksOptions,
): Promise<ListLinksResult> {
  const db = getDatabase(event)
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
  const pageLinks = await rowsToLinks(event, page)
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

function linkFilterCondition(db: LinkDatabase, options: LinkFilterOptions, event: H3Event) {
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
  if (options.url) conditions.push(eq(links.normalizedUrl, withoutQuery(options.url)))
  if (options.q) {
    const pattern = `%${options.q.toLowerCase().replace(/[!%_]/g, '!$&')}%`
    conditions.push(
      or(
        sql`lower(${links.slug}) like ${pattern} escape '!'`,
        sql`lower(${links.url}) like ${pattern} escape '!'`,
        sql`lower(coalesce(${links.comment}, '')) like ${pattern} escape '!'`,
        sql`exists (select 1 from ${linkTags} where ${linkTags.linkSlug} = ${links.slug} and lower(${linkTags.tagName}) like ${pattern} escape '!')`,
      )!,
    )
  }

  return and(...conditions)
}

export async function d1SearchLinks(
  event: H3Event,
  options: SearchLinksOptions,
): Promise<LinkSearchItem[]> {
  const db = getDatabase(event)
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
  return await addTagsToLinksFromDatabase(
    db,
    result,
    result.map((link) => link.slug),
  )
}

export async function d1CountLinks(event: H3Event, options: LinkFilterOptions): Promise<number> {
  const db = getDatabase(event)
  const [result] = await db
    .select({ count: count() })
    .from(links)
    .where(linkFilterCondition(db, options, event))
  return result?.count ?? 0
}

export async function d1ListTags(event: H3Event): Promise<{ name: string; count: number }[]> {
  return await getDatabase(event)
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
  return await getDatabase(event)
    .select({ email: links.ownerEmail, count: count() })
    .from(links)
    .groupBy(links.ownerEmail)
    .orderBy(asc(links.ownerEmail))
}
