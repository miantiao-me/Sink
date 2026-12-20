import { defineHandler, defineRouteMeta } from 'nitro'

import { ExactUrlSearchSchema } from '#shared/schemas/link'

import { searchLinks } from '../../utils/link-store'
import { parseValidatedBody } from '../../utils/validation'

defineRouteMeta({
  openAPI: {
    description:
      'Search links by an exact target URL without placing the URL in the request query string',
    security: [{ bearerAuth: [] }],
    requestBody: {
      required: true,
      content: { 'application/json': {} },
    },
  },
})

export default defineHandler(async (event) => {
  const query = await parseValidatedBody(event, ExactUrlSearchSchema)
  return await searchLinks(event, query)
})
