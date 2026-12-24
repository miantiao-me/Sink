import { defineHandler, defineRouteMeta } from 'nitro'
import { createError } from 'nitro/h3'

import { SetLinkOwnerSchema } from '#shared/schemas/link'

import { normalizeSlug, setLinkOwner } from '../../services/link-store'
import { assertLinkWritesAllowed } from '../../utils/link-processing'
import { isAdmin } from '../../utils/ownership'
import { parseValidatedBody } from '../../utils/validation'

defineRouteMeta({
  openAPI: {
    description: 'Assign or reassign a link owner. Admin only.',
    security: [{ bearerAuth: [] }],
    requestBody: {
      required: true,
      content: {
        'application/json': {
          schema: {
            type: 'object',
            required: ['slug', 'ownerEmail'],
            properties: {
              slug: { type: 'string', description: 'The slug of the link to reassign' },
              ownerEmail: {
                type: 'string',
                nullable: true,
                description: 'New owner email, or null/empty to unassign',
              },
            },
          },
        },
      },
    },
  },
})

export default defineHandler(async (event) => {
  if (!isAdmin(event)) throw createError({ status: 403, statusText: 'Forbidden' })

  assertLinkWritesAllowed(event, 'reassign link owners')

  const { slug: rawSlug, ownerEmail } = await parseValidatedBody(event, SetLinkOwnerSchema)
  const slug = normalizeSlug(event, rawSlug)

  if (!(await setLinkOwner(event, slug, ownerEmail)))
    throw createError({ status: 404, statusText: 'Link not found' })

  return { slug, ownerEmail }
})
