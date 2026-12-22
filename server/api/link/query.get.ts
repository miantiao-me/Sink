import { defineHandler, defineRouteMeta } from 'nitro'
import { createError, getValidatedQuery } from 'nitro/h3'

import { LinkSlugQuerySchema } from '#shared/schemas/link'

import { sanitizeLinkPassword } from '../../utils/link-password'
import { getLinkWithMetadata, normalizeSlug } from '../../utils/link-store'

defineRouteMeta({
  openAPI: {
    description: 'Query a short link by slug',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'slug',
        in: 'query',
        required: true,
        schema: { type: 'string' },
        description: 'The slug of the link to query',
      },
    ],
  },
})

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, LinkSlugQuerySchema.parse)
  const slug = normalizeSlug(event, query.slug)

  const { link, metadata } = await getLinkWithMetadata(event, slug)
  if (link) {
    return sanitizeLinkPassword({
      ...metadata,
      ...link,
    })
  }

  throw createError({
    status: 404,
    statusText: 'Not Found',
  })
})
