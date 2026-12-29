import { useCallback, useEffect, useRef, useState } from 'react'

import type { LogEvent } from '#shared/types/events'
import { useDocumentVisibility } from '@/hooks/use-document-visibility'
import { apiFetch } from '@/lib/api'
import type { DashboardSlugFilters } from '@/lib/dashboard-query'
import { appendPendingEvents, selectReplayEvents } from '@/lib/realtime-log-queue'
import { useRealtimeStore } from '@/stores/useRealtimeStore'

const INITIAL_REPLAY_LIMIT = 20
const MAX_VISIBLE_LOGS = 100
const MAX_PENDING_LOGS = 100
const MAX_KNOWN_LOGS = 1000
const REPLAY_INTERVAL_MS = 1000

export type RealtimeLogsViewState =
  | { phase: 'loading' }
  | { phase: 'error' }
  | { phase: 'empty' }
  | { phase: 'ready'; logs: LogEvent[]; refreshError: boolean }

export interface RealtimeLogRequest {
  signal: AbortSignal
  query: DashboardSlugFilters & {
    limit: number
    startAt: number
    endAt: number
  }
}

export interface UseRealtimeLogsOptions {
  loadEvents?: (request: RealtimeLogRequest) => Promise<readonly LogEvent[] | null | undefined>
  onReplayEvent?: (event: LogEvent) => void
}

export function useRealtimeLogs(options: UseRealtimeLogsOptions = {}) {
  const timeName = useRealtimeStore((state) => state.timeName)
  const timeRange = useRealtimeStore((state) => state.timeRange)
  const filters = useRealtimeStore((state) => state.filters)
  const isPaused = useRealtimeStore((state) => state.isPaused)
  const recordPulse = useRealtimeStore((state) => state.recordPulse)
  const visibility = useDocumentVisibility()

  const [view, setView] = useState<RealtimeLogsViewState>({ phase: 'loading' })
  const [retryCount, setRetryCount] = useState(0)

  const pendingLogsRef = useRef<LogEvent[]>([])
  // JS Set preserves insertion order, enabling O(1) FIFO eviction at MAX_KNOWN_LOGS.
  const knownIdsRef = useRef<Set<string>>(new Set())
  const hasSnapshotRef = useRef(false)
  const visibleCountRef = useRef(0)
  const fetchControllerRef = useRef<AbortController | null>(null)
  const fetchVersionRef = useRef(0)
  const replayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const latestRef = useRef({
    isPaused,
    visibility,
    loadEvents: options.loadEvents,
    onReplayEvent: options.onReplayEvent,
  })

  useEffect(() => {
    latestRef.current = {
      isPaused,
      visibility,
      loadEvents: options.loadEvents,
      onReplayEvent: options.onReplayEvent,
    }
  }, [isPaused, visibility, options.loadEvents, options.onReplayEvent])

  const stopReplayTimer = useCallback(() => {
    if (replayTimerRef.current !== null) {
      clearInterval(replayTimerRef.current)
      replayTimerRef.current = null
    }
  }, [])

  const emitReplayedEvent = useCallback(
    (event: LogEvent) => {
      if (latestRef.current.onReplayEvent) {
        latestRef.current.onReplayEvent(event)
        return
      }
      const lon = Number(event.longitude ?? 0)
      const lat = Number(event.latitude ?? 0)
      if (Number.isFinite(lon) && Number.isFinite(lat) && (lon !== 0 || lat !== 0))
        recordPulse(event.city || '', event.country || '', lon, lat)
    },
    [recordPulse],
  )

  const playNext = useCallback(() => {
    if (latestRef.current.visibility !== 'visible' || latestRef.current.isPaused) {
      stopReplayTimer()
      return
    }

    const event = pendingLogsRef.current.shift()
    if (!event) {
      stopReplayTimer()
      return
    }

    setView((prev) => {
      const prevLogs = prev.phase === 'ready' ? prev.logs : []
      const refreshError = prev.phase === 'ready' ? prev.refreshError : false
      const next = [event, ...prevLogs.filter((item) => item.id !== event.id)].slice(
        0,
        MAX_VISIBLE_LOGS,
      )
      visibleCountRef.current = next.length
      return { phase: 'ready', logs: next, refreshError }
    })
    emitReplayedEvent(event)

    if (!pendingLogsRef.current.length) stopReplayTimer()
  }, [emitReplayedEvent, stopReplayTimer])

  const startReplayTimer = useCallback(() => {
    if (
      replayTimerRef.current !== null ||
      latestRef.current.visibility !== 'visible' ||
      latestRef.current.isPaused
    )
      return
    if (!pendingLogsRef.current.length) return
    replayTimerRef.current = setInterval(playNext, REPLAY_INTERVAL_MS)
  }, [playNext])

  // Reset replay state whenever the window preset or filters change.
  const filterKey = JSON.stringify([timeName, filters])
  const prevFilterKeyRef = useRef(filterKey)

  useEffect(() => {
    if (prevFilterKeyRef.current === filterKey) return
    prevFilterKeyRef.current = filterKey
    setView({ phase: 'loading' })
    stopReplayTimer()
    pendingLogsRef.current = []
    knownIdsRef.current.clear()
    hasSnapshotRef.current = false
    visibleCountRef.current = 0
    fetchVersionRef.current++
    fetchControllerRef.current?.abort()
  }, [filterKey, stopReplayTimer])

  useEffect(() => {
    if (visibility !== 'visible' || isPaused) {
      stopReplayTimer()
      if (isPaused) {
        fetchVersionRef.current++
        fetchControllerRef.current?.abort()
      }
      return
    }
    if (pendingLogsRef.current.length > INITIAL_REPLAY_LIMIT)
      pendingLogsRef.current = pendingLogsRef.current.slice(-INITIAL_REPLAY_LIMIT)
    startReplayTimer()
  }, [visibility, isPaused, startReplayTimer, stopReplayTimer])

  useEffect(() => {
    if (isPaused || timeRange.startAt === 0) return

    const version = fetchVersionRef.current
    const controller = new AbortController()
    fetchControllerRef.current?.abort()
    fetchControllerRef.current = controller

    const run = async () => {
      if (!hasSnapshotRef.current) setView({ phase: 'loading' })

      try {
        const loader =
          latestRef.current.loadEvents ??
          ((request) =>
            apiFetch<LogEvent[]>('/api/logs/events', {
              signal: request.signal,
              query: request.query,
            }))

        const data = await loader({
          signal: controller.signal,
          query: {
            ...filters,
            limit: 100,
            startAt: timeRange.startAt,
            endAt: timeRange.endAt,
          },
        })

        if (controller.signal.aborted || version !== fetchVersionRef.current) return

        const nextLogs = (data ?? []).filter(
          (event) => event.timestamp >= timeRange.startAt && event.timestamp <= timeRange.endAt,
        )
        const replayEvents = selectReplayEvents(
          nextLogs,
          hasSnapshotRef.current ? knownIdsRef.current : undefined,
          INITIAL_REPLAY_LIMIT,
        )

        const knownIds = knownIdsRef.current
        for (const event of nextLogs) {
          if (knownIds.has(event.id)) continue
          knownIds.add(event.id)
          if (knownIds.size > MAX_KNOWN_LOGS) {
            const oldest = knownIds.values().next().value
            if (oldest !== undefined) knownIds.delete(oldest)
          }
        }

        hasSnapshotRef.current = true
        pendingLogsRef.current = appendPendingEvents(
          pendingLogsRef.current,
          replayEvents,
          MAX_PENDING_LOGS,
        )

        setView((prev) => {
          if (prev.phase === 'ready')
            return prev.refreshError ? { ...prev, refreshError: false } : prev
          if (!pendingLogsRef.current.length) return { phase: 'empty' }
          return prev
        })

        if (
          pendingLogsRef.current.length &&
          latestRef.current.visibility === 'visible' &&
          !latestRef.current.isPaused
        ) {
          if (visibleCountRef.current === 0) playNext()
          startReplayTimer()
        }
      } catch {
        if (!controller.signal.aborted && version === fetchVersionRef.current) {
          setView((prev) =>
            prev.phase === 'ready' ? { ...prev, refreshError: true } : { phase: 'error' },
          )
        }
      } finally {
        if (fetchControllerRef.current === controller) fetchControllerRef.current = null
      }
    }

    void run()

    return () => {
      controller.abort()
    }
  }, [
    timeRange.startAt,
    timeRange.endAt,
    filters,
    isPaused,
    retryCount,
    filterKey,
    playNext,
    startReplayTimer,
  ])

  useEffect(() => {
    return () => {
      stopReplayTimer()
      fetchControllerRef.current?.abort()
    }
  }, [stopReplayTimer])

  const retry = useCallback(() => {
    setRetryCount((count) => count + 1)
  }, [])

  return {
    view,
    isPaused,
    retry,
  }
}
