import { and, sql as d1Sql, eq, inArray } from 'drizzle-orm'
import type { RawBuilder } from 'kysely'
import { sql } from 'kysely'
import type { H3Event } from 'nitro/h3'
import { createError } from 'nitro/h3'

import { exclusionKeys } from '#shared/schemas/analytics'
import type { FilterQuery } from '#shared/schemas/query'
import { parseMetricValues } from '#shared/utils/metric-values'

import { links } from '../../database/schema'
import { getRequestDrizzle } from '../../utils/bindings'
import { getOwnerScope } from '../../utils/ownership'
import { blobsMap, logsMap } from './fields'
import { trafficTypes } from './traffic'

function queryValues(value: string, field?: string): string[] {
  const values =
    field && field !== 'slug' && field !== 'domain' && Object.hasOwn(exclusionKeys, field)
      ? parseMetricValues(value)
      : value.split(',')
  // oxlint-disable-next-line no-control-regex
  if (values.some((item) => /[\u0000-\u001f\u007f]/u.test(item)))
    throw createError({
      status: 400,
      statusText: 'Analytics filters must not contain control characters',
    })
  return values
}

async function ownerFilter(
  event: H3Event,
  email: string,
  ids: string[],
  slug?: string,
): Promise<RawBuilder<boolean>> {
  const db = getRequestDrizzle(event)
  // Pass a single JSON parameter so large ID lists stay within D1's parameter limit.
  const requested = ids.length
    ? inArray(links.id, d1Sql`(select value from json_each(${JSON.stringify(ids)}))`)
    : undefined
  const owned = await db
    .select({
      id: links.id,
      // Pair IDs with slugs even when several owners share an ID. Hex keeps the separator unambiguous.
      pair: d1Sql<string>`hex(${links.id}) || ':' || ${links.slug}`,
    })
    .from(links)
    .where(and(eq(links.ownerEmail, email), requested, slug ? eq(links.slug, slug) : undefined))

  if (ids.length && new Set(owned.map((link) => link.id)).size !== ids.length)
    throw createError({ status: 404, statusText: 'Not Found' })
  if (!owned.length) return sql<boolean>`1 = 0`

  return sql<boolean>`format('{}:{}', hex(index1), ${sql.ref(logsMap.slug)}) in (${sql.join(owned.map((link) => link.pair))})`
}

function timestampParam(seconds: number): string {
  const date = new Date(Math.floor(seconds) * 1000)
  if (Number.isNaN(date.getTime()))
    throw createError({ status: 400, statusText: 'Invalid analytics timestamp' })
  return date.toISOString()
}

export async function buildAnalyticsFilter(
  query: FilterQuery,
  event: H3Event,
): Promise<RawBuilder<boolean>> {
  const filters: RawBuilder<boolean>[] = []
  if (query.trafficType && query.trafficType !== 'all')
    filters.push(sql<boolean>`double3 = ${trafficTypes.indexOf(query.trafficType)}`)
  for (const [field, key] of Object.entries(exclusionKeys)) {
    const value = query[key]
    if (value === undefined) continue
    const column = sql.ref(logsMap[field as keyof typeof exclusionKeys])
    const values = field.startsWith('utm_') ? [value] : queryValues(value, field)
    filters.push(sql<boolean>`${column} not in (${sql.join(values)})`)
  }

  const ids = query.id ? [...new Set(queryValues(query.id).filter(Boolean))] : []
  if (ids.length) filters.push(sql<boolean>`index1 in (${sql.join(ids)})`)

  for (const [column, field] of Object.entries(blobsMap)) {
    const value = query[field as keyof FilterQuery]
    // UTM labels can contain commas. Empty labels select untagged visits.
    if ((field === 'utm_source' || field === 'utm_campaign') && typeof value === 'string')
      filters.push(sql<boolean>`${sql.ref(column)} = ${value}`)
    else if (typeof value === 'string' && value)
      filters.push(sql<boolean>`${sql.ref(column)} in (${sql.join(queryValues(value, field))})`)
  }

  // The SQL API requires a lower bound. Default to the full retention window.
  filters.push(
    query.startAt === undefined
      ? sql<boolean>`timestamp >= NOW() - INTERVAL '90' DAY`
      : sql<boolean>`timestamp >= ${timestampParam(query.startAt)}`,
  )
  if (query.endAt !== undefined)
    filters.push(sql<boolean>`timestamp <= ${timestampParam(query.endAt)}`)

  const scope = getOwnerScope(event)
  if (!scope.admin) {
    // Explicit IDs must be checked even if the slug filter excludes their rows.
    const slug = !ids.length && !query.slug?.includes(',') ? query.slug : undefined
    filters.push(await ownerFilter(event, scope.email, ids, slug))
  }

  return sql<boolean>`${sql.join(filters, sql` and `)}`
}
