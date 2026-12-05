import type { H3Event } from 'h3'
import type { RawBuilder } from 'kysely'
import type { FilterQuery } from '#shared/schemas/query'
import type { BlobsKey } from './access-log'
import { eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import { createError } from 'h3'
import { sql } from 'kysely'
import { links } from '../database/schema'
import { blobsMap, logsMap } from './access-log'
import { requireCloudflareEnv, requireD1Database } from './bindings'
import { getOwnerScope } from './ownership'

function queryValues(value: string, omitEmpty = false): string[] {
  if ([...value].some((character) => {
    const code = character.charCodeAt(0)
    return code <= 0x1F || code === 0x7F
  })) {
    throw new Error('Analytics filters must not contain control characters')
  }

  const values = value.split(',')
  return omitEmpty ? values.filter(Boolean) : values
}

function inFilter(column: string, values: string[]): RawBuilder<boolean> {
  return sql<boolean>`${sql.ref(column)} in (${sql.join(values.map(value => sql.lit(value)))})`
}

export async function buildAnalyticsOwnerFilter(event: H3Event, id: FilterQuery['id']): Promise<RawBuilder<boolean> | undefined> {
  const scope = getOwnerScope(event)
  if (scope.admin)
    return

  const requestedIds = new Set(id ? queryValues(id, true) : [])
  const db = drizzle(requireD1Database(requireCloudflareEnv(event)))
  const ownedLinks = await db.select({ id: links.id, slug: links.slug }).from(links).where(eq(links.ownerEmail, scope.email))
  const matchingLinks = requestedIds.size ? ownedLinks.filter(link => requestedIds.has(link.id)) : ownedLinks
  const linksById = Map.groupBy(matchingLinks, link => link.id)

  if (requestedIds.size > linksById.size)
    throw createError({ status: 404, statusText: 'Not Found' })
  if (!linksById.size)
    return sql<boolean>`1 = 0`

  // Link IDs can be supplied by callers. Match each ID to its owned slugs.
  const matches = Array.from(linksById, ([linkId, records]) => {
    const slugs = records.map(record => record.slug)
    return sql<boolean>`(index1 = ${sql.lit(linkId)} and ${inFilter(logsMap.slug!, slugs)})`
  })
  return sql<boolean>`(${sql.join(matches, sql` or `)})`
}

export function buildAnalyticsFilter(query: FilterQuery): RawBuilder<boolean> | undefined {
  const filters: RawBuilder<boolean>[] = []
  if (query.id) {
    const ids = queryValues(query.id, true)
    if (ids.length)
      filters.push(inFilter('index1', ids))
  }

  const blobKeys = Object.keys(blobsMap) as BlobsKey[]
  for (const blobKey of blobKeys) {
    const queryKey = blobsMap[blobKey] as keyof FilterQuery
    const value = query[queryKey]
    if (typeof value === 'string' && value)
      filters.push(inFilter(blobKey, queryValues(value)))
  }

  if (query.startAt) {
    const startTimestamp = Math.floor(Number(query.startAt))
    filters.push(sql<boolean>`${sql.ref('timestamp')} >= toDateTime(${sql.lit(startTimestamp)})`)
  }

  if (query.endAt) {
    const endTimestamp = Math.floor(Number(query.endAt))
    filters.push(sql<boolean>`${sql.ref('timestamp')} <= toDateTime(${sql.lit(endTimestamp)})`)
  }

  return filters.length ? sql<boolean>`${sql.join(filters, sql` and `)}` : undefined
}
