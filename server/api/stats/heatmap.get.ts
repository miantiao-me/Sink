import { defineHandler } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { buildHeatmapQuery, HeatmapQuerySchema } from '../../utils/analytics-queries'
import { useWAE } from '../../utils/cloudflare'

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, HeatmapQuerySchema.parse)
  return useWAE(event, await buildHeatmapQuery(query, event))
})
