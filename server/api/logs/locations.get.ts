import { defineHandler } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { QuerySchema } from '#shared/schemas/query'

import { buildLocationsQuery } from '../../utils/analytics-queries'
import { useWAE } from '../../utils/cloudflare'

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, QuerySchema.parse)
  return useWAE(event, await buildLocationsQuery(query, event))
})
