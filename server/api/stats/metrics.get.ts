import { defineHandler } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { executeAnalyticsQuery } from '../../services/analytics/client'
import { buildMetricsQuery, MetricsQuerySchema } from '../../services/analytics/queries'

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, MetricsQuerySchema)
  return executeAnalyticsQuery(event, await buildMetricsQuery(query, event))
})
