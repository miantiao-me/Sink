import { defineHandler } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { executeAnalyticsQuery } from '../../services/analytics/client'
import { buildHeatmapQuery, HeatmapQuerySchema } from '../../services/analytics/queries'

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, HeatmapQuerySchema)
  return executeAnalyticsQuery(event, await buildHeatmapQuery(query, event))
})
