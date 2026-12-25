import { defineHandler, defineRouteMeta } from 'nitro'
import { createError, getQuery, readBody } from 'nitro/h3'

import type { LinkMigrationRunResult } from '#shared/schemas/link-migration'
import { LinkMigrationRunSchema } from '#shared/schemas/link-migration'

import { runLinkMigrationPage } from '../../../services/link-store/migration'
import { isAdmin } from '../../../utils/ownership'
import { parseValidated } from '../../../utils/validation'

defineRouteMeta({
  openAPI: {
    description: 'Migrate one bounded page of legacy KV links to D1',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'cursor',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'Opaque migration run cursor',
      },
      {
        name: 'force',
        in: 'query',
        required: false,
        schema: { type: 'boolean', default: false },
        description: 'Rescan KV without overwriting D1 rows',
      },
    ],
    requestBody: {
      required: false,
      content: {
        'application/json': {
          schema: {
            type: 'object',
            properties: {
              cursor: { type: 'string', description: 'Opaque migration run cursor' },
              force: {
                type: 'boolean',
                default: false,
                description: 'Rescan KV without overwriting D1 rows',
              },
            },
          },
        },
      },
    },
  },
})

export default defineHandler(async (event): Promise<LinkMigrationRunResult> => {
  if (!isAdmin(event)) throw createError({ status: 403, statusText: 'Forbidden' })

  const body = await readBody<Record<string, unknown> | null>(event)
  const input = parseValidated(LinkMigrationRunSchema, Object.assign({}, getQuery(event), body))
  return runLinkMigrationPage(event, input)
})
