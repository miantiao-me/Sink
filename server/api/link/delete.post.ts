import { defineHandler, defineRouteMeta } from 'nitro'

import { DeleteLinkSchema } from '#shared/schemas/link'

import { assertLinkWritesAllowed, removeLink } from '../../utils/link-processing'
import { parseValidatedBody } from '../../utils/validation'

defineRouteMeta({
  openAPI: {
    description: 'Delete a short link',
    security: [{ bearerAuth: [] }],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: {
            type: 'object',
            required: ['slug'],
            properties: {
              slug: { type: 'string', description: 'The slug of the link to delete' },
              deleteAssets: {
                type: 'boolean',
                default: false,
                description: 'Also delete uploaded R2 images under this slug',
              },
            },
          },
        },
      },
    },
  },
})

export default defineHandler(async (event) => {
  assertLinkWritesAllowed(event, 'delete')
  const { slug, deleteAssets } = await parseValidatedBody(event, DeleteLinkSchema)
  await removeLink(event, slug, { deleteAssets })
  return new Response(null, { status: 204 })
})
