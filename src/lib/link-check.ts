import { type DashboardQuery, parseAnalysisQuery, serializeAnalysisQuery } from './dashboard-query'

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
