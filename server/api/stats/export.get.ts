import { defineHandler, defineRouteMeta } from 'nitro'
import { getValidatedQuery, setResponseHeader } from 'nitro/h3'

import { generateCsv } from '#shared/utils/csv'
import { createExportFilename } from '#shared/utils/export-file'

import { executeAnalyticsQuery } from '../../services/analytics/client'
import { buildAccessExportQuery, StatsExportQuerySchema } from '../../services/analytics/queries'

const CsvColumns = ['slug', 'url', 'viewer', 'views', 'referer'] as const

defineRouteMeta({
  openAPI: {
    description: 'Export access statistics as CSV',
    security: [{ bearerAuth: [] }],
  },
})

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, StatsExportQuerySchema)
  const { data } = await executeAnalyticsQuery(event, await buildAccessExportQuery(query, event))
  const csv = generateCsv(
    [...CsvColumns],
    data.map((row) => CsvColumns.map((column) => row[column])),
  )

  setResponseHeader(event, 'Content-Type', 'text/csv; charset=utf-8')
  setResponseHeader(
    event,
    'Content-Disposition',
    `attachment; filename="${createExportFilename('sink-access', 'csv')}"`,
  )
  setResponseHeader(event, 'Cache-Control', 'no-store')

  return csv
})
