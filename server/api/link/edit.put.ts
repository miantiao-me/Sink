import { defineHandler, defineRouteMeta } from 'nitro'
import { setResponseStatus } from 'nitro/h3'

import { EditLinkSchema } from '#shared/schemas/link'

import { assertLinkWritesAllowed, replaceLink } from '../../utils/link-processing'
import { parseValidatedBody } from '../../utils/validation'

defineRouteMeta({
  openAPI: {
    description: 'Edit an existing short link',
    security: [{ bearerAuth: [] }],
    requestBody: {
      required: true,
      content: { 'application/json': {} },
    },
  },
})

export default defineHandler(async (event) => {
  assertLinkWritesAllowed(event, 'edit')
  const link = await parseValidatedBody(event, EditLinkSchema)
  const response = await replaceLink(event, link)

  setResponseStatus(event, 201)
  return response
})
