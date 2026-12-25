import { asc, inArray, sql } from 'drizzle-orm'
import { chunk } from 'es-toolkit/array'
import type { H3Event } from 'nitro/h3'

import type { Link } from '#shared/schemas/link'
import { stripUrlQuery } from '#shared/utils/link-search'

import { links, linkTags } from '../../../database/schema'
import type { getRequestDrizzle } from '../../../utils/bindings'
import { getExpiration } from '../expiration'

type LinkRow = typeof links.$inferSelect

export type LinkDatabase = ReturnType<typeof getRequestDrizzle>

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
