import { defineHandler, defineRouteMeta } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { LinkFilterQuerySchema } from '#shared/schemas/link'

import { countLinks } from '../../utils/link-store'

defineRouteMeta({
  openAPI: {
    description:
      'Count links matching keyword, exact slug, URL, tag, and expiration status filters',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'q',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'Case-insensitive substring to match against slug, URL, comment, or tag',
      },
      {
        name: 'slug',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'Short link slug to match exactly',
      },
      {
        name: 'url',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'Normalized target URL to match exactly',
      },
      {
        name: 'tag',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'Exact normalized tag filter',
      },
      {
        name: 'domain',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'Exact domain filter (host)',
      },
      {
        name: 'owner',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description:
          'Admin-only: restrict to one owner email, or "__unassigned__" for links with no owner. Ignored for non-admins.',
      },
      {
        name: 'status',
        in: 'query',
        required: false,
        schema: { type: 'string', enum: ['active', 'expired', 'all'], default: 'active' },
        description: 'Expiration status filter',
      },
    ],
  },
})

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, LinkFilterQuerySchema.parse)
  return { count: await countLinks(event, query) }
})
