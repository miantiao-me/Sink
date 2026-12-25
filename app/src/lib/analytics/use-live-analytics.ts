import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AppState } from 'react-native'

import { APIError, getUserErrorMessage, isAbortError, type StatsFilters } from '../api/types'
import { t } from '../i18n'
import { useSession } from '../session/provider'
import { buildLiveSeries } from './chart-data'
import { loadLiveSnapshot } from './live-snapshot'

const LIVE_WINDOW_SECONDS = {
  '15m': 15 * 60,
  '30m': 30 * 60,
  '1h': 60 * 60,
}

export type LiveWindowPreset = keyof typeof LIVE_WINDOW_SECONDS

const POLL_INTERVAL_MS = 10_000

export type LiveLoadState =
  | { phase: 'loading' }
  | { phase: 'error'; message: string }
  | ({ phase: 'ready' } & Awaited<ReturnType<typeof loadLiveSnapshot>>)

export function useLiveAnalytics({
  enabled,
  isFocused,
  filters,
}: {
  enabled: boolean
  isFocused: boolean
  filters: StatsFilters
}) {
  const { api, handleAuthFailure } = useSession()
  const [windowPreset, setWindowPreset] = useState<LiveWindowPreset>('30m')
  const [paused, setPaused] = useState(false)
  const [refreshing, setRefreshing] = useState(false)
  const [appActive, setAppActive] = useState(() => AppState.currentState === 'active')
  const [state, setState] = useState<LiveLoadState>({ phase: 'loading' })

  const abortRef = useRef<AbortController | null>(null)
  const refreshingRef = useRef(false)
  const windowSec = LIVE_WINDOW_SECONDS[windowPreset]

  useEffect(() => {
    if (enabled) return
    setPaused(false)
    setWindowPreset('30m')
  }, [enabled])

  useEffect(() => {
    setState({ phase: 'loading' })
    return () => abortRef.current?.abort()
  }, [api, enabled, filters, windowSec])

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      setAppActive(next === 'active')
    })
    return () => sub.remove()
  }, [])

  const poll = useCallback(async () => {
    if (!api || (abortRef.current && !abortRef.current.signal.aborted)) return
    const controller = new AbortController()
    abortRef.current = controller

    const nowSec = Math.floor(Date.now() / 1000)
    const startSec = nowSec - windowSec

    try {
      const snapshot = await loadLiveSnapshot(api, {
        startAt: startSec,
        endAt: nowSec,
        filters,
        signal: controller.signal,
      })
      if (controller.signal.aborted) return

      setState((prev) => {
        if (
          snapshot.activity.status === 'error' &&
          prev.phase === 'ready' &&
          prev.activity.status !== 'unavailable'
        ) {
          return {
            ...snapshot,
            phase: 'ready',
            activity: { status: 'error', events: prev.activity.events },
          }
        }
        return { phase: 'ready', ...snapshot }
      })
    } catch (err) {
      if (controller.signal.aborted || isAbortError(err)) return
      if (err instanceof APIError && err.code === 'unauthorized') {
        handleAuthFailure()
        return
      }
      const message = getUserErrorMessage(err, t('analytics.live_stream_error'))
      setState((prev) => (prev.phase === 'ready' ? prev : { phase: 'error', message }))
    } finally {
      if (abortRef.current === controller) abortRef.current = null
    }
  }, [api, filters, handleAuthFailure, windowSec])

  const pullRefresh = useCallback(async () => {
    if (refreshingRef.current) return
    refreshingRef.current = true
    setRefreshing(true)
    try {
      await poll()
    } finally {
      refreshingRef.current = false
      setRefreshing(false)
    }
  }, [poll])

  const togglePaused = useCallback(() => {
    setPaused((p) => !p)
  }, [])

  const active = enabled && isFocused && appActive
  const needsSnapshot = paused && state.phase === 'loading'
  useEffect(() => {
    if (!active || (paused && !needsSnapshot)) return
    void poll()
    if (paused) return () => abortRef.current?.abort()
    const id = setInterval(() => {
      void poll()
    }, POLL_INTERVAL_MS)
    return () => {
      clearInterval(id)
      abortRef.current?.abort()
    }
  }, [active, needsSnapshot, paused, poll])

  const series = useMemo(() => {
    if (state.phase !== 'ready') {
      return buildLiveSeries([], windowSec)
    }
    return buildLiveSeries(state.views, windowSec, state.updatedAt)
  }, [state, windowSec])

  const windowVisitors = state.phase === 'ready' ? state.windowVisitors : 0

  return {
    windowPreset,
    setWindowPreset,
    windowSeconds: windowSec,
    paused,
    refreshing,
    active,
    togglePaused,
    state,
    series,
    windowVisitors,
    refresh: poll,
    pullRefresh,
  }
}
