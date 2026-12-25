import { defineHandler } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { executeAnalyticsQuery } from '../../services/analytics/client'
import { buildViewsQuery, ViewsQuerySchema } from '../../services/analytics/queries'

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, ViewsQuerySchema)
  return executeAnalyticsQuery(event, await buildViewsQuery(query, event))
})
