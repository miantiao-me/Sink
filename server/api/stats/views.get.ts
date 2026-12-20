import { defineHandler } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { buildViewsQuery, ViewsQuerySchema } from '../../utils/analytics-queries'
import { useWAE } from '../../utils/cloudflare'

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, ViewsQuerySchema.parse)
  return useWAE(event, await buildViewsQuery(query, event))
})
