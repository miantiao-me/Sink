import { defineHandler, defineRouteMeta } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { ListLinksQuerySchema } from '#shared/schemas/link'

import { sanitizeLinksPassword } from '../../utils/link-password'
import { listLinks } from '../../utils/link-store'

defineRouteMeta({
  openAPI: {
    description: 'List all short links with pagination',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'limit',
        in: 'query',
        required: false,
        schema: { type: 'integer', default: 20, maximum: 1000 },
        description: 'Maximum number of links to return',
      },
      {
        name: 'cursor',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'Pagination cursor from previous response',
      },
      {
        name: 'sort',
        in: 'query',
        required: false,
        schema: { type: 'string', enum: ['az', 'za', 'newest', 'oldest'], default: 'newest' },
        description: 'Link sort order',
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
  const { limit, cursor, sort, tag, domain, owner, status } = await getValidatedQuery(
    event,
    ListLinksQuerySchema.parse,
  )

  const list = await listLinks(event, { limit, cursor, sort, tag, domain, owner, status })
  return {
    ...list,
    links: sanitizeLinksPassword(list.links),
  }
})
