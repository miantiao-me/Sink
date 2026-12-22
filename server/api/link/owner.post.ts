import { defineHandler, defineRouteMeta } from 'nitro'
import { createError } from 'nitro/h3'
import { z } from 'zod'

import { SetLinkOwnerSchema } from '#shared/schemas/link'

import { assertLinkWritesAllowed } from '../../utils/link-processing'
import { normalizeSlug, setLinkOwner } from '../../utils/link-store'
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

  const body = await parseValidatedBody(event, SetLinkOwnerSchema)
  const slug = normalizeSlug(event, body.slug)
  const trimmed = body.ownerEmail?.trim() ?? ''
  const ownerEmail = trimmed ? trimmed.toLowerCase() : null

  if (ownerEmail && !z.string().email().safeParse(ownerEmail).success)
    throw createError({ status: 400, statusText: 'Invalid owner email' })

  if (!(await setLinkOwner(event, slug, ownerEmail)))
    throw createError({ status: 404, statusText: 'Link not found' })

  return { slug, ownerEmail }
})
