import { defineHandler, defineRouteMeta } from 'nitro'
import { setResponseStatus } from 'nitro/h3'

import { CreateLinkSchema } from '#shared/schemas/link'

import { upsertLink } from '../../utils/link-processing'
import { parseValidatedBody } from '../../utils/validation'

defineRouteMeta({
  openAPI: {
    description: 'Create a short link, or return the existing one when the slug is taken',
    security: [{ bearerAuth: [] }],
    requestBody: {
      required: true,
      content: { 'application/json': {} },
    },
  },
})

export default defineHandler(async (event) => {
  const link = await parseValidatedBody(event, CreateLinkSchema)
  const response = await upsertLink(event, link)

  if (response.status === 'created') setResponseStatus(event, 201)
  return response
})
