import type { Compilable, IdentifierNode, TableNode } from 'kysely'
import {
  DefaultQueryCompiler,
  DefaultQueryExecutor,
  MysqlAdapter,
  NOOP_QUERY_EXECUTOR,
  QueryCreator,
} from 'kysely'
import { createError } from 'nitro/h3'

import type { AnalyticsRow } from './analytics-fields'

type AnalyticsDatabase = Record<string, AnalyticsRow>

const datasetPattern = /^[a-z_][\w-]*$/i

class AnalyticsQueryCompiler extends DefaultQueryCompiler {
  protected override visitTable(node: TableNode): void {
    const {
      schema,
      identifier: { name },
    } = node.table
    if (schema || !datasetPattern.test(name)) throw new Error(`Invalid Analytics dataset: ${name}`)

    this.append(`events.analyticsEngine."${name}"`)
  }

  protected override visitIdentifier({ name }: IdentifierNode): void {
    if (!/^[a-z_]\w*$/i.test(name)) throw new Error(`Invalid Analytics identifier: ${name}`)

    this.append(name)
  }
}

// Kysely only compiles SQL. Cloudflare owns the connection and execution.
const analytics = new QueryCreator<AnalyticsDatabase>({
  executor: new DefaultQueryExecutor(
    new AnalyticsQueryCompiler(),
    new MysqlAdapter(),
    NOOP_QUERY_EXECUTOR,
  ),
})

export function createAnalyticsQuery(dataset: string) {
  if (!datasetPattern.test(dataset)) throw new Error(`Invalid Analytics dataset: ${dataset}`)

  return analytics.selectFrom(dataset)
}

export function compileAnalyticsQuery(query: Compilable): AnalyticsSQLQuery {
  const { sql, parameters } = query.compile()
  if (sql.length > 10 * 1024)
    throw createError({
      status: 400,
      statusText: 'Analytics query too long. Select fewer links or filters.',
    })

  if (
    !parameters.every(
      (value): value is AnalyticsSQLParameter =>
        value === null ||
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean',
    )
  ) {
    throw new TypeError('Invalid Analytics SQL parameter')
  }

  return { query: sql, params: parameters }
}
