import { defineHandler, defineRouteMeta } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { executeAnalyticsQuery } from '../../../services/analytics/client'
import {
  BatchMetricsQuerySchema,
  buildBatchMetricsQueries,
} from '../../../services/analytics/queries'

defineRouteMeta({
  openAPI: {
    description:
      'Return up to five analytics dimensions for the same filters. A failed dimension has a null result.',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'types',
        in: 'query',
        required: true,
        schema: { type: 'string' },
        description: 'Comma-separated names of the access-log dimensions.',
      },
    ],
  },
})

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, BatchMetricsQuerySchema)
  const statements = await buildBatchMetricsQueries(query, event)
  const entries = await Promise.all(
    statements.map(async ([type, statement]) => {
      const result = await executeAnalyticsQuery(event, statement).catch(() => null)
      return [type, result === null ? null : result.data] as const
    }),
  )
  return { data: Object.fromEntries(entries) }
})
