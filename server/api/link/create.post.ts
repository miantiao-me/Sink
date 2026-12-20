import { defineHandler, defineRouteMeta } from 'nitro'
import { setResponseStatus } from 'nitro/h3'

import { CreateLinkSchema } from '#shared/schemas/link'

import { saveNewLink } from '../../utils/link-processing'
import { parseValidatedBody } from '../../utils/validation'

// Nitro's defineRouteMeta extractor only supports static literals; request body
// schemas are injected into /_docs/openapi.json by server/middleware/0.openapi.ts.
defineRouteMeta({
  openAPI: {
    $global: {
      components: {
        securitySchemes: {
          bearerAuth: {
            type: 'http',
            scheme: 'bearer',
            description: 'Use SINK_SITE_TOKEN as the bearer token',
          },
        },
      },
    },
    description: 'Create a new short link',
    security: [{ bearerAuth: [] }],
    requestBody: {
      required: true,
      content: { 'application/json': {} },
    },
  },
})

export default defineHandler(async (event) => {
  const link = await parseValidatedBody(event, CreateLinkSchema)
  const response = await saveNewLink(event, link)

  setResponseStatus(event, 201)
  return response
})
