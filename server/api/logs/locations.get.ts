import { defineHandler } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { QuerySchema } from '#shared/schemas/query'

import { executeAnalyticsQuery } from '../../services/analytics/client'
import { buildLocationsQuery } from '../../services/analytics/queries'

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, QuerySchema)
  return executeAnalyticsQuery(event, await buildLocationsQuery(query, event))
})
