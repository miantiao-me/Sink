import { generateCsv } from '#shared/utils/csv'
import { createExportFilename } from '#shared/utils/export-file'
import type { LinkCheckResult } from '@/types'

import { type DashboardQuery, parseAnalysisQuery, serializeAnalysisQuery } from './dashboard-query'
import { saveAsCsv } from './file'

export function getDashboardLinkDetailLocation(slug: string, sourceQuery?: DashboardQuery) {
  return {
    to: '/dashboard/link' as const,
    search: sourceQuery
      ? serializeAnalysisQuery(parseAnalysisQuery(sourceQuery, false), { slug, allowSlugs: false })
      : { slug },
  }
}

export function getDashboardLinkDetailUrl(slug: string): string {
  return `/dashboard/link?slug=${encodeURIComponent(slug)}`
}

export function getLinkCheckResultLabelKey(
  result: Pick<LinkCheckResult, 'status' | 'ok'>,
): 'check.result.network_error' | 'check.result.normal' | 'check.result.broken' {
  if (result.status === 0) return 'check.result.network_error'
  return result.ok ? 'check.result.normal' : 'check.result.broken'
}

export function exportAbnormalCheckResultsCsv(
  results: LinkCheckResult[],
  formatLabel: (
    key: 'check.result.network_error' | 'check.result.normal' | 'check.result.broken',
  ) => string,
  origin: string,
): void {
  const rows = results.filter((result) => !result.ok)
  if (!rows.length) return

  const header = ['slug', 'url', 'status', 'result', 'error', 'duration', 'checkedAt', 'detailUrl']
  const body = rows.map((result) => [
    result.slug,
    result.url,
    result.status,
    formatLabel(getLinkCheckResultLabelKey(result)),
    result.error ?? '',
    result.duration,
    result.checkedAt,
    `${origin}${getDashboardLinkDetailUrl(result.slug)}`,
  ])

  saveAsCsv(generateCsv(header, body), createExportFilename('sink-link-check', 'csv'))
}
