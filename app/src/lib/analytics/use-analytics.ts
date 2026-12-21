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

export interface AnalyticsSnapshot {
  counters: LinkCounters
  previousCounters: LinkCounters | null
  views: ViewDataPoint[]
  topLinks: MetricRow[]
  /** `null` when the server doesn't expose `/api/stats/heatmap`. */
  heatmapRows: HeatmapRow[] | null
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
  const [clockMs, setClockMs] = useState(() => Date.now())

  const [filters, setFilters] = useState<StatsFilters>(() => (routeSlug ? { slug: routeSlug } : {}))
  const [state, setState] = useState<AnalyticsLoadState>({ phase: 'loading' })

  // On-demand cache for the selected breakdown dimension keyed by scope+dim.
  const [dimCache, setDimCache] = useState<Record<string, MetricRow[]>>({})
  const [dimError, setDimError] = useState<{ key: string; message: string } | null>(null)
  const [dimRetryNonce, setDimRetryNonce] = useState(0)

  const mainAbortRef = useRef<AbortController | null>(null)
  const dimAbortRef = useRef<AbortController | null>(null)
  const genRef = useRef(0)
  const prevApiRef = useRef(api)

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
    setClockMs(Date.now())
    setState({ phase: 'loading' })
  }, [api])

  const setPreset = useCallback((next: StatsRangePreset) => {
    setPresetState(next)
    setClockMs(Date.now())
  }, [])

  const windowRange = useMemo(
    () => computeRangeWindow(preset, appliedCustom.start, appliedCustom.end, new Date(clockMs)),
    [appliedCustom.end, appliedCustom.start, clockMs, preset],
  )

  const scopeKey = useMemo(
    () => `${windowRange.start}:${windowRange.end}:${JSON.stringify(filters)}`,
    [filters, windowRange.end, windowRange.start],
  )
  const dimCacheKey = `${scopeKey}:${activeDimension}`

  const loadCore = useCallback(
    async (
      trigger: 'auto' | 'pull' = 'auto',
      rangeOverride?: ReturnType<typeof computeRangeWindow>,
    ) => {
      if (!api) return
      mainAbortRef.current?.abort()
      const controller = new AbortController()
      mainAbortRef.current = controller
      const gen = ++genRef.current

      setState((prev) => {
        if (prev.phase === 'ready') {
          return {
            ...prev,
            sync: trigger === 'pull' ? 'refreshing' : 'swapping',
          }
        }
        return { phase: 'loading' }
      })

      const activeRange = rangeOverride ?? windowRange
      const { start, end, unit } = activeRange
      const prevRange = computePreviousRange(activeRange, preset)
      const signal = controller.signal

      try {
        const [counterRows, prevCounterRows, viewRows, heatmapResult, topLinksRows] =
          await Promise.all([
            api.counters({ startAt: start, endAt: end, filters, signal }),
            api
              .counters({
                startAt: prevRange.start,
                endAt: prevRange.end,
                filters,
                signal,
              })
              .catch(optionalDataFailure),
            api.views({ unit, startAt: start, endAt: end, filters, signal }),
            api
              .heatmap({ startAt: start, endAt: end, filters, signal })
              .then((rows) => ({ ok: true as const, rows }))
              .catch((err) => {
                optionalDataFailure(err)
                return { ok: false as const, rows: null }
              }),
            filters.slug
              ? Promise.resolve<MetricRow[]>([])
              : api
                  .metrics({
                    type: 'slug',
                    startAt: start,
                    endAt: end,
                    limit: 10,
                    filters,
                    signal,
                  })
                  .catch((err) => {
                    optionalDataFailure(err)
                    return []
                  }),
          ])

        if (genRef.current !== gen || signal.aborted) return

        const first = counterRows[0]
        const prevFirst = prevCounterRows?.[0]

        if (trigger === 'pull') {
          setDimCache({})
          setDimError(null)
        }

        setState((prev) => {
          // Preserve previous heatmap rows on transient 5xx/network failure so
          // the card isn't falsely hidden as "unsupported by server".
          const heatmapRows = heatmapResult.ok
            ? heatmapResult.rows
            : prev.phase === 'ready'
              ? prev.data.heatmapRows
              : null

          return {
            phase: 'ready',
            sync: 'idle',
            error: null,
            data: {
              counters: first
                ? {
                    visits: first.visits,
                    visitors: first.visitors,
                    referers: first.referers,
                  }
                : ZERO_COUNTERS,
              previousCounters: prevCounterRows
                ? prevFirst
                  ? {
                      visits: prevFirst.visits,
                      visitors: prevFirst.visitors,
                      referers: prevFirst.referers,
                    }
                  : ZERO_COUNTERS
                : null,
              views: viewRows,
              topLinks: topLinksRows,
              heatmapRows,
            },
          }
        })
      } catch (err) {
        if (isAbortError(err) || genRef.current !== gen) return
        if (err instanceof APIError && err.code === 'unauthorized') {
          handleAuthFailure()
          return
        }
        const message = getUserErrorMessage(err, translate('analytics.load_error_fallback'))

        setState((prev) =>
          prev.phase === 'ready'
            ? { ...prev, sync: 'idle', error: message }
            : { phase: 'error', message },
        )
      }
    },
    [api, filters, handleAuthFailure, preset, windowRange],
  )

  // Debounced core load when range/filters change (paused while Live tab is active).
  useEffect(() => {
    if (!enabled) {
      mainAbortRef.current?.abort()
      return
    }
    const timer = setTimeout(() => {
      void loadCore('auto')
    }, 150)
    return () => {
      clearTimeout(timer)
      mainAbortRef.current?.abort()
    }
  }, [enabled, loadCore])

  // On-demand single-dimension fetch with caching & cancellation.
  const cachedDimRows = dimCache[dimCacheKey]
  useEffect(() => {
    if (!api || !enabled) {
      dimAbortRef.current?.abort()
      return
    }
    if (cachedDimRows !== undefined) {
      setDimError(null)
      return
    }

    dimAbortRef.current?.abort()
    const controller = new AbortController()
    dimAbortRef.current = controller
    setDimError((prev) => (prev?.key === dimCacheKey ? null : prev))

    const timer = setTimeout(async () => {
      try {
        const rows = await api.metrics({
          type: activeDimension,
          startAt: windowRange.start,
          endAt: windowRange.end,
          limit: 10,
          filters,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setDimCache((prev) => ({ ...prev, [dimCacheKey]: rows }))
      } catch (err) {
        if (isAbortError(err)) return
        if (err instanceof APIError && err.code === 'unauthorized') {
          handleAuthFailure()
          return
        }
        setDimError({
          key: dimCacheKey,
          message: getUserErrorMessage(err, translate('analytics.breakdown_error')),
        })
      }
    }, 120)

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
    async (trigger: 'auto' | 'pull' = 'auto') => {
      const now = Date.now()
      setClockMs(now)
      const freshRange = computeRangeWindow(
        preset,
        appliedCustom.start,
        appliedCustom.end,
        new Date(now),
      )
      await loadCore(trigger, freshRange)
    },
    [appliedCustom.end, appliedCustom.start, loadCore, preset],
  )

  const retryDimension = useCallback(() => {
    setDimError(null)
    setDimRetryNonce((n) => n + 1)
  }, [])

  const applyCustomRange = useCallback(() => {
    setClockMs(Date.now())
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
