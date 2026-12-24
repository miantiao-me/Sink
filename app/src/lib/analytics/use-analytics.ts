import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import {
  APIError,
  getUserErrorMessage,
  isAbortError,
  optionalDataFailure,
  ZERO_COUNTERS,
  type HeatmapRow,
  type LinkCounters,
  type MetricRow,
  type StatsDimension,
  type StatsFilters,
  type StatsRangePreset,
  type ViewDataPoint,
} from '../api/types'
import { t as translate } from '../i18n'
import { useI18n } from '../i18n/provider'
import { useSession } from '../session/provider'
import { buildFilterChips, computePreviousRange, computeRangeWindow } from '../stats'

const FILTER_DEBOUNCE_MS = 400

export interface AnalyticsSnapshot {
  counters: LinkCounters
  previousCounters?: LinkCounters | null
  views: ViewDataPoint[]
  topLinks: DimensionLoadState
  /** `null` when the server doesn't expose `/api/stats/heatmap`. */
  heatmapRows?: HeatmapRow[] | null
}

/** Explicit discriminated union eliminates hasLoaded/swapping/error contradictions. */
export type AnalyticsLoadState =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | {
      phase: 'ready'
      sync: 'idle' | 'swapping' | 'refreshing'
      data: AnalyticsSnapshot
      error: string | null
    }

export type DimensionLoadState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; rows: MetricRow[] }

function readCounters(row: LinkCounters | undefined): LinkCounters {
  return row
    ? { visits: row.visits, visitors: row.visitors, referers: row.referers }
    : ZERO_COUNTERS
}

function createDefaultCustomRange(): { start: Date; end: Date } {
  const end = new Date()
  return { start: new Date(end.getTime() - 7 * 86_400_000), end }
}

/** Sink & Slite only filter empty strings on UTM columns (untagged visits). */
export function canFilterDimensionValue(dim: StatsDimension, rawName: string): boolean {
  if (rawName.length > 0) return true
  return dim === 'utm_source' || dim === 'utm_campaign'
}

export function useAnalytics(
  routeSlug: string | undefined,
  activeDimension: StatsDimension,
  enabled = true,
) {
  const { api, handleAuthFailure } = useSession()
  const { locale } = useI18n()

  const [preset, setPresetState] = useState<StatsRangePreset>('last7d')
  const [appliedCustom, setAppliedCustom] = useState(createDefaultCustomRange)
  const [customStart, setCustomStart] = useState(() => appliedCustom.start)
  const [customEnd, setCustomEnd] = useState(() => appliedCustom.end)
  const [clock, setClock] = useState(() => new Date())

  const [filters, setFilters] = useState<StatsFilters>(() => (routeSlug ? { slug: routeSlug } : {}))
  const [state, setState] = useState<AnalyticsLoadState>({ phase: 'loading' })

  // On-demand cache for the selected breakdown dimension keyed by scope+dim.
  const [dimCache, setDimCache] = useState<Record<string, MetricRow[]>>({})
  const [dimError, setDimError] = useState<{ key: string; message: string } | null>(null)
  const [dimRetryNonce, setDimRetryNonce] = useState(0)

  const prevApiRef = useRef(api)
  const requestedFilters = useRef(filters)

  // Sync incoming single-link shortcut from Link Detail.
  useEffect(() => {
    if (!routeSlug) return
    setFilters((prev) => (prev.slug === routeSlug ? prev : { ...prev, slug: routeSlug }))
  }, [routeSlug])

  // Clear caches and instance-specific filters when switching instances.
  useEffect(() => {
    if (prevApiRef.current === api) return
    prevApiRef.current = api
    setDimCache({})
    setDimError(null)
    setFilters({})
    setClock(new Date())
    setState({ phase: 'loading' })
  }, [api])

  const setPreset = useCallback(
    (next: StatsRangePreset) => {
      if (next === preset) return
      setPresetState(next)
      setClock(new Date())
    },
    [preset],
  )

  const windowRange = useMemo(
    () => computeRangeWindow(preset, appliedCustom.start, appliedCustom.end, clock),
    [appliedCustom.end, appliedCustom.start, clock, preset],
  )

  const scopeKey = useMemo(
    () => `${windowRange.start}:${windowRange.end}:${JSON.stringify(filters)}`,
    [filters, windowRange.end, windowRange.start],
  )
  const dimCacheKey = `${scopeKey}:${activeDimension}`

  const loadCore = useCallback(
    async (signal: AbortSignal) => {
      if (!api) return
      setState((prev) =>
        prev.phase === 'ready'
          ? { ...prev, sync: prev.sync === 'refreshing' ? 'refreshing' : 'swapping', error: null }
          : { phase: 'loading' },
      )
      const { start, end, unit } = windowRange
      const prevRange = computePreviousRange(windowRange)

      try {
        const [counterRows, viewRows] = await Promise.all([
          api.counters({ startAt: start, endAt: end, filters, signal }),
          api.views({ unit, startAt: start, endAt: end, filters, signal }),
        ])
        if (signal.aborted) return

        setState((prev) => ({
          phase: 'ready',
          sync: prev.phase === 'ready' ? prev.sync : 'swapping',
          error: null,
          data: {
            counters: readCounters(counterRows[0]),
            views: viewRows,
            topLinks: prev.phase === 'ready' ? prev.data.topLinks : { status: 'loading' },
            heatmapRows: prev.phase === 'ready' ? prev.data.heatmapRows : undefined,
          },
        }))

        const [prevCounterRows, heatmapResult, topLinks] = await Promise.all([
          api
            .counters({
              startAt: prevRange.start,
              endAt: prevRange.end,
              filters,
              signal,
            })
            .catch(optionalDataFailure),
          api
            .heatmap({ startAt: start, endAt: end, filters, signal })
            .then((rows) => ({ ok: true as const, rows }))
            .catch((err) => {
              optionalDataFailure(err)
              return { ok: false as const, rows: null }
            }),
          filters.slug
            ? Promise.resolve(null)
            : api
                .metrics({
                  type: 'slug',
                  startAt: start,
                  endAt: end,
                  filters,
                  signal,
                })
                .then((rows) => ({ status: 'ready' as const, rows }))
                .catch((err) => {
                  optionalDataFailure(err)
                  return {
                    status: 'error' as const,
                    message: getUserErrorMessage(err, translate('analytics.breakdown_error')),
                  }
                }),
        ])

        if (signal.aborted) return

        setState((prev) => {
          if (signal.aborted || prev.phase !== 'ready') return prev

          return {
            ...prev,
            sync: 'idle',
            data: {
              ...prev.data,
              previousCounters: prevCounterRows ? readCounters(prevCounterRows[0]) : null,
              topLinks: topLinks ?? prev.data.topLinks,
              heatmapRows: heatmapResult.ok ? heatmapResult.rows : (prev.data.heatmapRows ?? null),
            },
          }
        })
      } catch (err) {
        if (signal.aborted || isAbortError(err)) return
        if (err instanceof APIError && err.code === 'unauthorized') {
          handleAuthFailure()
        }
        const message = getUserErrorMessage(err, translate('analytics.load_error_fallback'))

        setState((prev) =>
          prev.phase === 'ready'
            ? {
                ...prev,
                sync: 'idle',
                error: message,
                data: {
                  ...prev.data,
                  previousCounters: prev.data.previousCounters ?? null,
                  topLinks:
                    prev.data.topLinks.status === 'loading'
                      ? { status: 'error', message }
                      : prev.data.topLinks,
                  heatmapRows: prev.data.heatmapRows ?? null,
                },
              }
            : { phase: 'error', message },
        )
      }
    },
    [api, filters, handleAuthFailure, windowRange],
  )

  // Debounced core load when range/filters change (paused while Live tab is active).
  useEffect(() => {
    if (!enabled) return
    const controller = new AbortController()
    const timer = setTimeout(
      () => {
        requestedFilters.current = filters
        void loadCore(controller.signal)
      },
      requestedFilters.current === filters ? 150 : FILTER_DEBOUNCE_MS,
    )
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [enabled, filters, loadCore])

  // On-demand single-dimension fetch with caching & cancellation.
  const cachedDimRows = dimCache[dimCacheKey]
  useEffect(() => {
    if (!api || !enabled) return
    if (cachedDimRows !== undefined) {
      setDimError(null)
      return
    }

    const controller = new AbortController()
    setDimError((prev) => (prev?.key === dimCacheKey ? null : prev))

    const timer = setTimeout(
      async () => {
        try {
          const rows = await api.metrics({
            type: activeDimension,
            startAt: windowRange.start,
            endAt: windowRange.end,
            filters,
            signal: controller.signal,
          })
          if (controller.signal.aborted) return
          setDimCache((prev) => ({ ...prev, [dimCacheKey]: rows }))
        } catch (err) {
          if (controller.signal.aborted || isAbortError(err)) return
          if (err instanceof APIError && err.code === 'unauthorized') {
            handleAuthFailure()
            return
          }
          setDimError({
            key: dimCacheKey,
            message: getUserErrorMessage(err, translate('analytics.breakdown_error')),
          })
        }
      },
      requestedFilters.current === filters ? 120 : FILTER_DEBOUNCE_MS,
    )

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [
    activeDimension,
    api,
    cachedDimRows,
    dimCacheKey,
    dimRetryNonce,
    enabled,
    filters,
    handleAuthFailure,
    windowRange.end,
    windowRange.start,
  ])

  const reload = useCallback(
    (trigger: 'auto' | 'pull' = 'auto') => {
      if (state.phase === 'ready' && state.sync !== 'idle') return
      if (trigger === 'pull') {
        setState((prev) =>
          prev.phase === 'ready' ? { ...prev, sync: 'refreshing', error: null } : prev,
        )
        setDimCache({})
        setDimError(null)
      }
      setClock(new Date())
    },
    [state],
  )

  const retryDimension = useCallback(() => {
    setDimError(null)
    setDimRetryNonce((n) => n + 1)
  }, [])

  const applyCustomRange = useCallback(() => {
    setClock(new Date())
    setAppliedCustom({ start: customStart, end: customEnd })
  }, [customEnd, customStart])

  const toggleCrossFilter = useCallback((dim: StatsDimension, rawName: string) => {
    if (!canFilterDimensionValue(dim, rawName)) return
    setFilters((prev) => {
      const next = { ...prev }
      if (next[dim] === rawName) delete next[dim]
      else next[dim] = rawName
      return next
    })
  }, [])

  const removeFilter = useCallback((key: keyof StatsFilters) => {
    setFilters((prev) => {
      const next = { ...prev }
      delete next[key]
      return next
    })
  }, [])

  const clearAllFilters = useCallback(() => {
    setFilters({})
  }, [])

  const setSlugFilter = useCallback((slug?: string) => {
    setFilters((prev) => {
      const next = { ...prev }
      if (slug) next.slug = slug
      else delete next.slug
      return next
    })
  }, [])

  const activeFilterChips = useMemo(
    () => buildFilterChips(filters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [filters, locale],
  )

  const activeDimError = dimError?.key === dimCacheKey ? dimError.message : null
  const dimensionState: DimensionLoadState =
    cachedDimRows !== undefined
      ? { status: 'ready', rows: cachedDimRows }
      : activeDimError
        ? { status: 'error', message: activeDimError }
        : { status: 'loading' }

  return {
    preset,
    setPreset,
    customStart,
    setCustomStart,
    customEnd,
    setCustomEnd,
    applyCustomRange,
    filters,
    activeFilterChips,
    toggleCrossFilter,
    removeFilter,
    clearAllFilters,
    setSlugFilter,
    windowRange,
    state,
    dimensionState,
    retryDimension,
    reload,
  }
}
