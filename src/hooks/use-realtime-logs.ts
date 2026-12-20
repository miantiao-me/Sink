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

  const [logs, setLogs] = useState<LogEvent[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(false)
  const [hasSnapshot, setHasSnapshot] = useState(false)
  const [retryCount, setRetryCount] = useState(0)

  const pendingLogsRef = useRef<LogEvent[]>([])
  const knownIdsRef = useRef<Set<string>>(new Set())
  const knownQueueRef = useRef<string[]>([])
  const hasSnapshotRef = useRef(false)
  const visibleCountRef = useRef(0)
  const fetchControllerRef = useRef<AbortController | null>(null)
  const fetchVersionRef = useRef(0)
  const replayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const isPausedRef = useRef(isPaused)
  const visibilityRef = useRef(visibility)
  const loadEventsRef = useRef(options.loadEvents)
  const onReplayEventRef = useRef(options.onReplayEvent)

  useEffect(() => {
    isPausedRef.current = isPaused
    visibilityRef.current = visibility
    loadEventsRef.current = options.loadEvents
    onReplayEventRef.current = options.onReplayEvent
  }, [isPaused, visibility, options.loadEvents, options.onReplayEvent])

  const stopReplayTimer = useCallback(() => {
    if (replayTimerRef.current !== null) {
      clearInterval(replayTimerRef.current)
      replayTimerRef.current = null
    }
  }, [])

  const emitReplayedEvent = useCallback(
    (event: LogEvent) => {
      if (onReplayEventRef.current) {
        onReplayEventRef.current(event)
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
    if (visibilityRef.current !== 'visible' || isPausedRef.current) {
      stopReplayTimer()
      return
    }

    const event = pendingLogsRef.current.shift()
    if (!event) {
      stopReplayTimer()
      return
    }

    setLogs((prev) => {
      const next = [event, ...prev.filter((item) => item.id !== event.id)].slice(
        0,
        MAX_VISIBLE_LOGS,
      )
      visibleCountRef.current = next.length
      return next
    })
    emitReplayedEvent(event)

    if (!pendingLogsRef.current.length) stopReplayTimer()
  }, [emitReplayedEvent, stopReplayTimer])

  const startReplayTimer = useCallback(() => {
    if (
      replayTimerRef.current !== null ||
      visibilityRef.current !== 'visible' ||
      isPausedRef.current
    )
      return
    if (!pendingLogsRef.current.length) return
    replayTimerRef.current = setInterval(playNext, REPLAY_INTERVAL_MS)
  }, [playNext])

  // Reset replay state whenever the window preset or filters change.
  const filterKey = `${timeName}|${filters.slug ?? ''}|${filters.domain ?? ''}`
  const prevFilterKeyRef = useRef(filterKey)

  useEffect(() => {
    if (prevFilterKeyRef.current === filterKey) return
    prevFilterKeyRef.current = filterKey
    stopReplayTimer()
    pendingLogsRef.current = []
    knownIdsRef.current.clear()
    knownQueueRef.current = []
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
      setLoading(true)
      setError(false)
      if (!hasSnapshotRef.current) {
        setLogs([])
        setHasSnapshot(false)
      }

      try {
        const loader =
          loadEventsRef.current ??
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

        for (const event of nextLogs) {
          if (knownIdsRef.current.has(event.id)) continue
          knownIdsRef.current.add(event.id)
          knownQueueRef.current.push(event.id)
        }
        while (knownQueueRef.current.length > MAX_KNOWN_LOGS) {
          const evicted = knownQueueRef.current.shift()
          if (evicted) knownIdsRef.current.delete(evicted)
        }

        hasSnapshotRef.current = true
        setHasSnapshot(true)

        pendingLogsRef.current = appendPendingEvents(
          pendingLogsRef.current,
          replayEvents,
          MAX_PENDING_LOGS,
        )
        if (
          pendingLogsRef.current.length &&
          visibilityRef.current === 'visible' &&
          !isPausedRef.current
        ) {
          if (visibleCountRef.current === 0) playNext()
          startReplayTimer()
        }
      } catch {
        if (!controller.signal.aborted && version === fetchVersionRef.current) setError(true)
      } finally {
        if (fetchControllerRef.current === controller) fetchControllerRef.current = null
        if (version === fetchVersionRef.current) setLoading(false)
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
    logs,
    loading,
    error,
    hasSnapshot,
    isPaused,
    retry,
  }
}
