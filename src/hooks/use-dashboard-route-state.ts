import { useLocation, useNavigate } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'

import type { DashboardQuery } from '@/lib/dashboard-query'
import {
  isSameDashboardQuery,
  parseAnalysisQuery,
  parseDashboardSlug,
  parseLinksQuery,
  parseRealtimeQuery,
  serializeAnalysisQuery,
  serializeLinksQuery,
  serializeRealtimeQuery,
} from '@/lib/dashboard-query'
import {
  ANALYSIS_DIMENSION_FILTER_KEYS,
  type AnalysisDimensionFilterKey,
  useAnalysisStore,
} from '@/stores/useAnalysisStore'
import { useLinksStore } from '@/stores/useLinksStore'
import { useRealtimeStore } from '@/stores/useRealtimeStore'

export function parseSearchStringToQuery(searchStr: string): DashboardQuery {
  const params = new URLSearchParams(searchStr.startsWith('?') ? searchStr.slice(1) : searchStr)
  const query: DashboardQuery = {}
  for (const key of new Set(params.keys())) {
    const values = params.getAll(key)
    query[key] = values.length > 1 ? values : values[0]
  }
  return query
}

export function getDashboardLinkDetailSearch(
  slug: string,
  currentSearchStr = '',
): Record<string, string | string[]> {
  const query = currentSearchStr ? parseSearchStringToQuery(currentSearchStr) : {}
  const parsed = parseAnalysisQuery(query, false)
  return serializeAnalysisQuery(parsed, { slug, allowSlugs: false })
}

export function useDashboardLinksRouteState() {
  const { searchStr } = useLocation()
  const navigate = useNavigate()
  const status = useLinksStore((state) => state.status)
  const sort = useLinksStore((state) => state.sort)
  const tag = useLinksStore((state) => state.tag)
  const domain = useLinksStore((state) => state.domain)
  const owner = useLinksStore((state) => state.owner)
  const lastAppliedSearchRef = useRef<string | null>(null)
  const searchStrRef = useRef(searchStr)

  useEffect(() => {
    searchStrRef.current = searchStr
    if (lastAppliedSearchRef.current === searchStr) return
    lastAppliedSearchRef.current = searchStr
    const parsed = parseLinksQuery(parseSearchStringToQuery(searchStr))
    useLinksStore.getState().syncFromQuery(parsed)
  }, [searchStr])

  useEffect(() => {
    if (lastAppliedSearchRef.current === null) return
    // Read fresh store state so same-commit URL -> store syncs never see stale closures.
    const state = useLinksStore.getState()
    const expected = serializeLinksQuery({
      status: state.status,
      sort: state.sort,
      tag: state.tag || undefined,
      domain: state.domain || undefined,
      owner: state.owner || undefined,
    })
    const current = parseSearchStringToQuery(searchStrRef.current)
    if (!isSameDashboardQuery(current, expected)) {
      void navigate({
        to: '/dashboard/links',
        search: expected,
        replace: true,
      })
    }
  }, [status, sort, tag, domain, owner, navigate])
}

export function useDashboardAnalysisRouteState(options: { detail?: boolean } = {}) {
  const detail = Boolean(options.detail)
  const { searchStr } = useLocation()
  const navigate = useNavigate()
  const datePreset = useAnalysisStore((state) => state.datePreset)
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)
  const viewMode = useAnalysisStore((state) => state.viewMode)
  const heatmapMetric = useAnalysisStore((state) => state.heatmapMetric)
  const lastAppliedSearchRef = useRef<string | null>(null)
  const searchStrRef = useRef(searchStr)

  useEffect(() => {
    searchStrRef.current = searchStr
    const key = `${detail ? 'detail' : 'all'}:${searchStr}`
    if (lastAppliedSearchRef.current === key) return
    lastAppliedSearchRef.current = key
    const parsed = parseAnalysisQuery(parseSearchStringToQuery(searchStr), !detail)
    useAnalysisStore.getState().syncFromQuery({
      ...parsed,
      dimensions: parsed.dimensions ?? {},
    })
  }, [searchStr, detail])

  useEffect(() => {
    if (lastAppliedSearchRef.current === null) return
    const state = useAnalysisStore.getState()
    const current = parseSearchStringToQuery(searchStrRef.current)
    const slug = detail ? parseDashboardSlug(current.slug) : undefined
    const dimensions: Partial<Record<AnalysisDimensionFilterKey, string>> = {}
    for (const key of ANALYSIS_DIMENSION_FILTER_KEYS) {
      const val = state.filters[key]
      if (val !== undefined) dimensions[key] = val
    }
    const expected = serializeAnalysisQuery(
      {
        datePreset: state.datePreset,
        dateRange: state.datePreset ? undefined : [state.dateRange.startAt, state.dateRange.endAt],
        slugs: detail ? [] : (state.filters.slug?.split(',').filter(Boolean) ?? []),
        domain: detail ? undefined : state.filters.domain,
        utm_source: state.filters.utm_source,
        utm_campaign: state.filters.utm_campaign,
        dimensions,
        view: state.viewMode,
        metric: state.heatmapMetric,
      },
      { slug, allowSlugs: !detail },
    )
    if (!isSameDashboardQuery(current, expected)) {
      void navigate({
        to: detail ? '/dashboard/link' : '/dashboard/analysis',
        search: expected,
        replace: true,
      })
    }
  }, [
    datePreset,
    dateRange.startAt,
    dateRange.endAt,
    filters,
    viewMode,
    heatmapMetric,
    detail,
    navigate,
  ])
}

export function useDashboardRealtimeRouteState() {
  const { searchStr } = useLocation()
  const navigate = useNavigate()
  const timeName = useRealtimeStore((state) => state.timeName)
  const filters = useRealtimeStore((state) => state.filters)
  const lastAppliedSearchRef = useRef<string | null>(null)
  const searchStrRef = useRef(searchStr)

  useEffect(() => {
    searchStrRef.current = searchStr
    if (lastAppliedSearchRef.current === searchStr) return
    lastAppliedSearchRef.current = searchStr
    const parsed = parseRealtimeQuery(parseSearchStringToQuery(searchStr))
    useRealtimeStore.getState().syncFromQuery(parsed)
  }, [searchStr])

  useEffect(() => {
    if (lastAppliedSearchRef.current === null) return
    const state = useRealtimeStore.getState()
    const expected = serializeRealtimeQuery({
      window: state.timeName,
      slugs: state.filters.slug?.split(',').filter(Boolean) ?? [],
      domain: state.filters.domain,
    })
    const current = parseSearchStringToQuery(searchStrRef.current)
    if (!isSameDashboardQuery(current, expected)) {
      void navigate({
        to: '/dashboard/realtime',
        search: expected,
        replace: true,
      })
    }
  }, [timeName, filters, navigate])
}
