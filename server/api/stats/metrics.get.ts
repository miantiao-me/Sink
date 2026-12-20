import { defineHandler } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { buildMetricsQuery, MetricsQuerySchema } from '../../utils/analytics-queries'
import { useWAE } from '../../utils/cloudflare'

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, MetricsQuerySchema.parse)
  return useWAE(event, await buildMetricsQuery(query, event))
})
