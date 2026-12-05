import type { H3Event } from 'h3'
import type { RawBuilder } from 'kysely'
import type { FilterQuery, Query } from '#shared/schemas/query'
import type { BlobsMap, DoublesMap } from './access-log'
import { sql } from 'kysely'
import { z } from 'zod'
import { FilterQuerySchema, QuerySchema } from '#shared/schemas/query'
import { blobsMap, doublesMap, logsMap } from './access-log'
import { createAnalyticsQuery } from './analytics-sql'
import { buildAnalyticsFilter, buildAnalyticsOwnerFilter } from './query-filter'
import { getSafeTimezone } from './time'

type MetricType = BlobsMap[keyof BlobsMap] | DoublesMap[keyof DoublesMap]

const validMetricTypes = [...Object.values(blobsMap), ...Object.values(doublesMap)] as [MetricType, ...MetricType[]]

const viewUnits = { minute: '%Y-%m-%d %H:%i', hour: '%Y-%m-%d %H', day: '%Y-%m-%d' } as const

const ClientTimezoneSchema = z.string()
  .regex(/^[\w+-]+(?:\/[\w+-]+)*$/)
  .max(64)
  .default('Etc/UTC')
  .describe('IANA timezone used to bucket timestamps.')

export const ViewsQuerySchema = FilterQuerySchema.extend({
  unit: z.enum(['minute', 'hour', 'day']).describe('Time bucket size.'),
  clientTimezone: ClientTimezoneSchema,
})

export const MetricsQuerySchema = QuerySchema.extend({
  type: z.enum(validMetricTypes).describe('The access-log dimension to group by.'),
})

export const HeatmapQuerySchema = FilterQuerySchema.extend({
  clientTimezone: ClientTimezoneSchema,
})

export const StatsExportQuerySchema = FilterQuerySchema.refine(
  query => query.startAt === undefined || query.endAt === undefined || query.startAt <= query.endAt,
  { message: 'startAt must be less than or equal to endAt', path: ['startAt'] },
)

export type ViewsQuery = z.infer<typeof ViewsQuerySchema>
export type MetricsQuery = z.infer<typeof MetricsQuerySchema>
export type HeatmapQuery = z.infer<typeof HeatmapQuerySchema>
export type StatsExportQuery = z.infer<typeof StatsExportQuerySchema>

/** Weighted distinct count: COUNT(DISTINCT col) * SUM(_sample_interval) / COUNT() ≈ actual distinct count */
function weightedDistinct(column: string): RawBuilder<number> {
  return sql<number>`ROUND(COUNT(DISTINCT ${sql.ref(column)}) * SUM(_sample_interval) / COUNT())`
}

function weightedReferers(column: string): RawBuilder<number> {
  const reference = sql.ref(column)
  return sql<number>`ROUND((COUNT(DISTINCT ${reference}) - MAX(if(${reference} = ${sql.lit('')}, ${sql.lit(1)}, ${sql.lit(0)}))) * SUM(_sample_interval) / COUNT())`
}

// Workers Analytics Engine retains data for 3 months; bounding unbounded queries lets it prune partitions.
const DEFAULT_RETENTION_DAYS = 90

/** The dataset query every analytics endpoint starts from, with the shared filters applied. */
async function filteredQuery(query: FilterQuery, event: H3Event) {
  const filter = buildAnalyticsFilter(query)
  const ownerFilter = await buildAnalyticsOwnerFilter(event, query.id)
  const { dataset } = useRuntimeConfig(event)
  let analyticsQuery = createAnalyticsQuery(dataset)
  if (filter)
    analyticsQuery = analyticsQuery.where(filter)
  if (!query.startAt)
    analyticsQuery = analyticsQuery.where(sql<boolean>`${sql.ref('timestamp')} >= NOW() - INTERVAL ${sql.lit(String(DEFAULT_RETENTION_DAYS))} DAY`)
  if (ownerFilter)
    analyticsQuery = analyticsQuery.where(ownerFilter)
  return analyticsQuery
}

export async function buildCountersQuery(query: FilterQuery, event: H3Event) {
  const statement = (await filteredQuery(query, event)).select([
    sql<number>`SUM(_sample_interval)`.as('visits'),
    weightedDistinct(logsMap.ip!).as('visitors'),
    weightedDistinct(logsMap.referer!).as('referers'),
  ])

  return query.id
    ? statement.select(sql.ref('index1').as('id')).groupBy('index1')
    : statement
}

export async function buildViewsQuery(query: ViewsQuery, event: H3Event) {
  const timezone = getSafeTimezone(query.clientTimezone)

  return (await filteredQuery(query, event))
    .select([
      sql<string>`formatDateTime(${sql.ref('timestamp')}, ${sql.lit(viewUnits[query.unit])}, ${sql.lit(timezone)})`.as('time'),
      sql<number>`SUM(_sample_interval)`.as('visits'),
      sql<number>`COUNT(DISTINCT ${sql.ref(logsMap.ip!)})`.as('visitors'),
    ])
    .groupBy('time')
    .orderBy('time')
}

export async function buildMetricsQuery(query: MetricsQuery, event: H3Event) {
  const metricColumn = logsMap[query.type] as string

  return (await filteredQuery(query, event))
    .select([
      sql.ref(metricColumn).as('name'),
      sql<number>`SUM(_sample_interval)`.as('count'),
    ])
    .groupBy('name')
    .orderBy('count', 'desc')
    .limit(sql.lit(query.limit))
}

export async function buildHeatmapQuery(query: HeatmapQuery, event: H3Event) {
  const timezone = getSafeTimezone(query.clientTimezone)
  const tzTimestamp = sql<string>`toDateTime(toUnixTimestamp(${sql.ref('timestamp')}), ${sql.lit(timezone)})`

  return (await filteredQuery(query, event))
    .select([
      sql<number>`toDayOfWeek(${tzTimestamp})`.as('weekday'),
      sql<number>`toHour(${tzTimestamp})`.as('hour'),
      sql<number>`SUM(_sample_interval)`.as('visits'),
      sql<number>`COUNT(DISTINCT ${sql.ref(logsMap.ip!)})`.as('visitors'),
    ])
    .groupBy(['weekday', 'hour'])
    .orderBy('weekday')
    .orderBy('hour')
}

export async function buildAccessExportQuery(query: StatsExportQuery, event: H3Event) {
  return (await filteredQuery(query, event))
    .select([
      sql.ref(logsMap.slug!).as('slug'),
      sql.ref(logsMap.url!).as('url'),
      weightedDistinct(logsMap.ip!).as('viewer'),
      sql<number>`SUM(_sample_interval)`.as('views'),
      weightedReferers(logsMap.referer!).as('referer'),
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
  // Use SUM(_sample_interval) instead of count() to account for sampling
  return (await filteredQuery(query, event))
    .where('double1', '!=', sql.lit(0))
    .where('double2', '!=', sql.lit(0))
    .select([
      sql.ref('blob8').as(blobsMap.blob8),
      sql.ref('double1').as(doublesMap.double1),
      sql.ref('double2').as(doublesMap.double2),
      sql<number>`SUM(_sample_interval)`.as('count'),
    ])
    .groupBy(['blob8', 'double1', 'double2'])
    .orderBy('count', 'desc')
    .limit(sql.lit(query.limit))
}
