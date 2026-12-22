import { and, asc, desc, eq, gt, lt, or } from 'drizzle-orm'
import { createError } from 'nitro/h3'

import type { LinkSortBy, LinkStatus } from '#shared/types/link'

import { links } from '../../database/schema'

const D1_CURSOR_PREFIX = 'd1:v1:'

export interface LinkPageFilters {
  sort: LinkSortBy
  status: LinkStatus
  tag?: string
  domain?: string
  owner?: string
}

interface LinkPagePosition {
  slug: string
  createdAt?: number
}

export function encodeLinkCursor(
  filters: LinkPageFilters,
  last: Required<LinkPagePosition>,
): string {
  const { sort, tag, domain, owner, status } = filters
  const json = JSON.stringify({
    sort,
    slug: last.slug,
    createdAt: last.createdAt,
    tag,
    domain,
    owner,
    status,
  })
  // Escape characters outside Latin-1 so existing v1 cursors stay compatible.
  const encoded = json.replace(
    /[\u0100-\uFFFF]/g,
    (character) => `\\u${character.charCodeAt(0).toString(16).padStart(4, '0')}`,
  )
  return `${D1_CURSOR_PREFIX}${btoa(encoded)}`
}

function decodeLinkCursor(
  cursor: string | undefined,
  filters: LinkPageFilters,
): LinkPagePosition | undefined {
  if (!cursor) return undefined

  try {
    if (!cursor.startsWith(D1_CURSOR_PREFIX)) throw new Error('Missing cursor prefix')

    const decoded = JSON.parse(atob(cursor.slice(D1_CURSOR_PREFIX.length))) as Partial<
      LinkPageFilters & LinkPagePosition
    >
    const { sort, tag, domain, owner, status } = filters
    if (
      decoded.sort !== sort ||
      decoded.tag !== tag ||
      decoded.domain !== domain ||
      decoded.owner !== owner ||
      decoded.status !== status ||
      typeof decoded.slug !== 'string'
    )
      throw new Error('Cursor does not match filters')
    if ((sort === 'newest' || sort === 'oldest') && typeof decoded.createdAt !== 'number')
      throw new TypeError('Cursor is missing creation time')

    return { slug: decoded.slug, createdAt: decoded.createdAt }
  } catch {
    throw createError({ status: 400, statusText: 'Invalid pagination cursor' })
  }
}

export function getLinkPage(filters: LinkPageFilters, rawCursor: string | undefined) {
  const cursor = decodeLinkCursor(rawCursor, filters)
  const { sort } = filters
  if (sort === 'az' || sort === 'za') {
    const order = sort === 'az' ? asc(links.slug) : desc(links.slug)
    const after = sort === 'az' ? gt : lt
    return { order: [order], condition: cursor && after(links.slug, cursor.slug) }
  }

  const order = sort === 'newest' ? desc(links.createdAt) : asc(links.createdAt)
  const after = sort === 'newest' ? lt : gt
  const condition =
    cursor?.createdAt === undefined
      ? undefined
      : or(
          after(links.createdAt, cursor.createdAt),
          and(eq(links.createdAt, cursor.createdAt), gt(links.slug, cursor.slug)),
        )
  return { order: [order, asc(links.slug)], condition }
}
