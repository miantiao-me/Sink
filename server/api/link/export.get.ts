import { defineHandler, defineRouteMeta } from 'nitro'
import { getValidatedQuery, setResponseHeader } from 'nitro/h3'
import { z } from 'zod'

import type { ExportData } from '#shared/schemas/link'
import { ListLinksQuerySchema } from '#shared/schemas/link'

import { getRuntimeConfig } from '../../config/runtime'
import { listLinks } from '../../services/link-store'
import { protectLinkPasswordForExport } from '../../utils/link-password'

defineRouteMeta({
  openAPI: {
    description: 'Export all links with pagination',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'cursor',
        in: 'query',
        required: false,
        schema: { type: 'string' },
        description: 'Pagination cursor from previous response',
      },
      {
        name: 'status',
        in: 'query',
        required: false,
        schema: { type: 'string', enum: ['active', 'expired', 'all'], default: 'all' },
        description: 'Expiration status filter',
      },
    ],
  },
})

const ExportQuerySchema = ListLinksQuerySchema.pick({ cursor: true }).extend({
  status: z.enum(['active', 'expired', 'all']).default('all'),
})

export default defineHandler(async (event) => {
  const { cursor, status } = await getValidatedQuery(event, ExportQuerySchema)
  const limit = getRuntimeConfig(event).public.kvBatchLimit

  const list = await listLinks(event, {
    limit,
    cursor,
    status,
    backfillExpiration: true,
    includeOwner: false,
  })
  const links = await Promise.all(list.links.map(protectLinkPasswordForExport))

  const exportData: ExportData = {
    version: '1.0',
    exportedAt: new Date().toISOString(),
    count: links.length,
    links,
    cursor: list.cursor,
    list_complete: list.list_complete,
  }

  setResponseHeader(event, 'Content-Type', 'application/json')
  setResponseHeader(event, 'Cache-Control', 'no-store')

  return exportData
})
