import { defineHandler, defineRouteMeta } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { SearchLinksQuerySchema } from '#shared/schemas/link'

import { searchLinks } from '../../utils/link-store'

defineRouteMeta({
  openAPI: {
    description:
      'Search links with a non-empty keyword, exact slug, or exact URL. Tag and status only filter those searches; requests without a search selector return an empty array.',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'q',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description:
          'Non-empty case-insensitive substring to match against slug, URL, comment, or tag',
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
      {
        name: 'limit',
        in: 'query',
        required: false,
        schema: { type: 'integer', minimum: 1, maximum: 1000, default: 20 },
        description: 'Maximum matches for keyword or exact URL searches',
      },
    ],
  },
})

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, SearchLinksQuerySchema.parse)
  if (!query.q && !query.slug && !query.url) return []

  return await searchLinks(event, query)
})
