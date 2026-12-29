import { trimPathRight, useLocation, useNavigate } from '@tanstack/react-router'
import { pick } from 'es-toolkit'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { parseQuery } from 'ufo'

import type { DashboardQuery, DashboardQueryOutput } from '@/lib/dashboard-query'
import {
  ANALYSIS_DIMENSION_KEYS,
  isSameDashboardQuery,
  parseAnalysisQuery,
  parseDashboardSlug,
  parseLinksQuery,
  parseRealtimeQuery,
  serializeAnalysisQuery,
  serializeLinksQuery,
  serializeRealtimeQuery,
} from '@/lib/dashboard-query'
import { useAnalysisStore } from '@/stores/useAnalysisStore'
import { useLinksStore } from '@/stores/useLinksStore'
import { useRealtimeStore } from '@/stores/useRealtimeStore'

export function parseSearchStringToQuery(searchStr: string): DashboardQuery {
  return parseQuery(searchStr) as DashboardQuery
}

export function getDashboardLinkDetailSearch(
  slug: string,
  currentSearchStr = '',
): Record<string, string | string[]> {
  const query = currentSearchStr ? parseSearchStringToQuery(currentSearchStr) : {}
  const parsed = parseAnalysisQuery(query, false)
  return serializeAnalysisQuery(parsed, { slug, allowSlugs: false })
}

type DashboardRoutePath =
  | '/dashboard/links'
  | '/dashboard/analysis'
  | '/dashboard/link'
  | '/dashboard/realtime'

function useSyncRouteQuery(options: {
  to: DashboardRoutePath
  syncKey?: string
  applyFromQuery: (query: DashboardQuery) => void
  buildExpectedQuery: (current: DashboardQuery) => DashboardQueryOutput
  deps: readonly unknown[]
}) {
  const { pathname, searchStr } = useLocation()
  const isCurrentRoute = trimPathRight(pathname) === options.to
  const navigate = useNavigate()
  const lastAppliedSearchRef = useRef<string | null>(null)
  const searchStrRef = useRef(searchStr)
  const latestRef = useRef(options)

  useLayoutEffect(() => {
    latestRef.current = options
  })

  const effectiveKey = options.syncKey ? `${options.syncKey}:${searchStr}` : searchStr

  useLayoutEffect(() => {
    // The outgoing page stays mounted while the next route loads.
    if (!isCurrentRoute) return
    searchStrRef.current = searchStr
    if (lastAppliedSearchRef.current === effectiveKey) return
    lastAppliedSearchRef.current = effectiveKey
    latestRef.current.applyFromQuery(parseSearchStringToQuery(searchStr))
  }, [isCurrentRoute, searchStr, effectiveKey])

  useEffect(() => {
    if (!isCurrentRoute || lastAppliedSearchRef.current === null) return
    const current = parseSearchStringToQuery(searchStrRef.current)
    const expected = latestRef.current.buildExpectedQuery(current)
    if (!isSameDashboardQuery(current, expected)) {
      void navigate({
        to: latestRef.current.to,
        search: expected,
        replace: true,
        resetScroll: false,
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- callers pass explicit store selector deps
  }, [isCurrentRoute, navigate, ...options.deps])
}

export function useDashboardLinksRouteState() {
  const status = useLinksStore((state) => state.status)
  const sort = useLinksStore((state) => state.sort)
  const tag = useLinksStore((state) => state.tag)
  const domain = useLinksStore((state) => state.domain)
  const owner = useLinksStore((state) => state.owner)

  useSyncRouteQuery({
    to: '/dashboard/links',
    applyFromQuery: (query) => useLinksStore.getState().syncFromQuery(parseLinksQuery(query)),
    buildExpectedQuery: () => {
      const state = useLinksStore.getState()
      return serializeLinksQuery({
        status: state.status,
        sort: state.sort,
        tag: state.tag || undefined,
        domain: state.domain || undefined,
        owner: state.owner || undefined,
      })
    },
    deps: [status, sort, tag, domain, owner],
  })
}

export function useDashboardAnalysisRouteState(options: { detail?: boolean } = {}) {
  const detail = Boolean(options.detail)
  const datePreset = useAnalysisStore((state) => state.datePreset)
  const dateRange = useAnalysisStore((state) => state.dateRange)
  const filters = useAnalysisStore((state) => state.filters)
  const viewMode = useAnalysisStore((state) => state.viewMode)
  const heatmapMetric = useAnalysisStore((state) => state.heatmapMetric)

  useSyncRouteQuery({
    to: detail ? '/dashboard/link' : '/dashboard/analysis',
    syncKey: detail ? 'detail' : 'all',
    applyFromQuery: (query) =>
      useAnalysisStore.getState().syncFromQuery(parseAnalysisQuery(query, !detail)),
    buildExpectedQuery: (current) => {
      const state = useAnalysisStore.getState()
      const slug = detail ? parseDashboardSlug(current.slug) : undefined
      return serializeAnalysisQuery(
        {
          datePreset: state.datePreset,
          dateRange: state.datePreset
            ? undefined
            : [state.dateRange.startAt, state.dateRange.endAt],
          slugs: detail ? [] : (state.filters.slug?.split(',').filter(Boolean) ?? []),
          domain: detail ? undefined : state.filters.domain,
          dimensions: pick(state.filters, ANALYSIS_DIMENSION_KEYS),
          view: state.viewMode,
          metric: state.heatmapMetric,
        },
        { slug, allowSlugs: !detail },
      )
    },
    deps: [
      datePreset,
      dateRange.startAt,
      dateRange.endAt,
      filters,
      viewMode,
      heatmapMetric,
      detail,
    ],
  })
}

export function useDashboardRealtimeRouteState() {
  const timeName = useRealtimeStore((state) => state.timeName)
  const filters = useRealtimeStore((state) => state.filters)

  useSyncRouteQuery({
    to: '/dashboard/realtime',
    applyFromQuery: (query) => useRealtimeStore.getState().syncFromQuery(parseRealtimeQuery(query)),
    buildExpectedQuery: () => {
      const state = useRealtimeStore.getState()
      return serializeRealtimeQuery({
        window: state.timeName,
        slugs: state.filters.slug?.split(',').filter(Boolean) ?? [],
        domain: state.filters.domain,
        dimensions: pick(state.filters, ANALYSIS_DIMENSION_KEYS),
      })
    },
    deps: [timeName, filters],
  })
}
