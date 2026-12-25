import type { RawBuilder } from 'kysely'
import { sql } from 'kysely'
import type { H3Event } from 'nitro/h3'
import { z } from 'zod'

import type { FilterQuery, Query } from '#shared/schemas/query'
import { FilterQuerySchema, QuerySchema } from '#shared/schemas/query'

import { getRuntimeConfig } from '../../config/runtime'
import { blobFields, doubleFields, logsMap } from './fields'
import { buildAnalyticsFilter } from './filters'
import { createAnalyticsQuery } from './sql'

const viewUnits = { minute: '%Y-%m-%d %H:%i', hour: '%Y-%m-%d %H', day: '%Y-%m-%d' } as const

const ClientTimezoneSchema = z
  .string()
  .regex(/^[\w+-]+(?:\/[\w+-]+)*$/)
  .max(64)
  .default('Etc/UTC')
  .describe('IANA timezone used to bucket timestamps.')

export const ViewsQuerySchema = FilterQuerySchema.extend({
  unit: z.enum(['minute', 'hour', 'day']).describe('Time bucket size.'),
  clientTimezone: ClientTimezoneSchema,
})

const MetricTypeSchema = z.enum([...blobFields, ...doubleFields])

export const MetricsQuerySchema = QuerySchema.extend({
  type: MetricTypeSchema.describe('The access-log dimension to group by.'),
})

export const BatchMetricsQuerySchema = QuerySchema.extend({
  types: z
    .string()
    .max(128)
    .transform((types) => types.split(','))
    .pipe(z.array(MetricTypeSchema).min(1).max(5)),
})

export const HeatmapQuerySchema = FilterQuerySchema.extend({
  clientTimezone: ClientTimezoneSchema,
})

export const StatsExportQuerySchema = FilterQuerySchema.refine(
  (query) =>
    query.startAt === undefined || query.endAt === undefined || query.startAt <= query.endAt,
  { message: 'startAt must be less than or equal to endAt', path: ['startAt'] },
)

export type ViewsQuery = z.infer<typeof ViewsQuerySchema>
export type MetricsQuery = z.infer<typeof MetricsQuerySchema>
type BatchMetricsQuery = z.infer<typeof BatchMetricsQuerySchema>
export type HeatmapQuery = z.infer<typeof HeatmapQuerySchema>
export type StatsExportQuery = z.infer<typeof StatsExportQuerySchema>

function getSafeTimezone(timezone: string): string {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: timezone }).resolvedOptions()
    return timezone
  } catch {
    return 'Etc/UTC'
  }
}

function distinctCount(column: string): RawBuilder<number> {
  return sql<number>`COUNT(DISTINCT ${sql.ref(column)})`
}

function distinctReferers(): RawBuilder<number> {
  const column = logsMap.referer
  return sql<number>`${distinctCount(column)} - if(countIf(${sql.ref(column)} = '') > 0, 1, 0)`
}

async function filteredQuery(query: FilterQuery, event: H3Event) {
  const { dataset } = getRuntimeConfig(event)
  return createAnalyticsQuery(dataset).where(await buildAnalyticsFilter(query, event))
}

export async function buildCountersQuery(query: FilterQuery, event: H3Event) {
  const statement = (await filteredQuery(query, event)).select([
    sql<number>`COUNT(*)`.as('visits'),
    distinctCount(logsMap.ip).as('visitors'),
    distinctCount(logsMap.referer).as('referers'),
  ])

  return query.id
    ? statement.select(sql.ref<string>('index1').as('id')).groupBy('index1')
    : statement
}

export async function buildViewsQuery(query: ViewsQuery, event: H3Event) {
  const timezone = getSafeTimezone(query.clientTimezone)

  return (await filteredQuery(query, event))
    .select([
      sql<string>`formatDateTime(${sql.ref('timestamp')}, ${sql.lit(viewUnits[query.unit])}, ${sql.lit(timezone)})`.as(
        'time',
      ),
      sql<number>`COUNT(*)`.as('visits'),
      distinctCount(logsMap.ip).as('visitors'),
    ])
    .groupBy('time')
    .orderBy('time')
}

function selectMetrics(
  statement: Awaited<ReturnType<typeof filteredQuery>>,
  type: MetricsQuery['type'],
  limit: number,
) {
  return statement
    .select([sql.ref<string | number>(logsMap[type]).as('name'), sql<number>`COUNT(*)`.as('count')])
    .groupBy('name')
    .orderBy('count', 'desc')
    .limit(sql.lit(limit))
}

export async function buildMetricsQuery(query: MetricsQuery, event: H3Event) {
  return selectMetrics(await filteredQuery(query, event), query.type, query.limit)
}

export async function buildBatchMetricsQueries(query: BatchMetricsQuery, event: H3Event) {
  const statement = await filteredQuery(query, event)
  return Array.from(
    new Set(query.types),
    (type) => [type, selectMetrics(statement, type, query.limit)] as const,
  )
}

export async function buildHeatmapQuery(query: HeatmapQuery, event: H3Event) {
  const timezone = getSafeTimezone(query.clientTimezone)
  const tzTimestamp = sql<string>`toDateTime(toUnixTimestamp(${sql.ref('timestamp')}), ${sql.lit(timezone)})`

  return (await filteredQuery(query, event))
    .select([
      sql<number>`toDayOfWeek(${tzTimestamp})`.as('weekday'),
      sql<number>`toHour(${tzTimestamp})`.as('hour'),
      sql<number>`COUNT(*)`.as('visits'),
      distinctCount(logsMap.ip).as('visitors'),
    ])
    .groupBy(['weekday', 'hour'])
    .orderBy('weekday')
    .orderBy('hour')
}

export async function buildAccessExportQuery(query: StatsExportQuery, event: H3Event) {
  return (await filteredQuery(query, event))
    .select([
      sql.ref<string>(logsMap.slug).as('slug'),
      sql.ref<string>(logsMap.url).as('url'),
      distinctCount(logsMap.ip).as('viewer'),
      sql<number>`COUNT(*)`.as('views'),
      distinctReferers().as('referer'),
    ])
    .groupBy(['slug', 'url'])
    .orderBy('views', 'desc')
}

export async function buildEventsQuery(query: Query, event: H3Event) {
  return (await filteredQuery(query, event))
    .selectAll()
    .orderBy('timestamp', 'desc')
    .limit(sql.lit(query.limit))
}

export async function buildLocationsQuery(query: Query, event: H3Event) {
  return (await filteredQuery(query, event))
    .where(logsMap.latitude, '!=', sql.lit(0))
    .where(logsMap.longitude, '!=', sql.lit(0))
    .select([
      sql.ref<string>(logsMap.city).as('city'),
      sql.ref<number>(logsMap.latitude).as('latitude'),
      sql.ref<number>(logsMap.longitude).as('longitude'),
      sql<number>`COUNT(*)`.as('count'),
    ])
    .groupBy([logsMap.city, logsMap.latitude, logsMap.longitude])
    .orderBy('count', 'desc')
    .limit(sql.lit(query.limit))
}
