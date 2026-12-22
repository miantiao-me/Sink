import { createContext, useCallback, useContext, useRef, useState } from 'react'

import { apiFetch } from '@/lib/api'
import type { CounterData } from '@/types'

interface CountersResponse {
  data?: (CounterData & { id: string })[]
}

const DEFAULT_COUNTERS: CounterData = Object.freeze({
  visits: 0,
  visitors: 0,
  referers: 0,
})

export interface LinkCountersContextValue {
  countersMap: Record<string, CounterData>
  counterErrorIds: Set<string>
  retryCounter: (id: string) => void
}

export const LinkCountersContext = createContext<LinkCountersContextValue | null>(null)

export function useLinkCountersContext() {
  return useContext(LinkCountersContext)
}

export function useLinkCounters() {
  const [countersMap, setCountersMap] = useState<Record<string, CounterData>>({})
  const [counterErrorIds, setCounterErrorIds] = useState<Set<string>>(() => new Set())
  const pendingIdsRef = useRef<Set<string>>(new Set())
  const requestVersionsRef = useRef<Map<string, number>>(new Map())
  const requestVersionRef = useRef(0)

  const fetchCounters = useCallback(async (ids: string[]) => {
    const requestIds = [...new Set(ids)].filter((id) => id && !pendingIdsRef.current.has(id))
    if (!requestIds.length) return

    const version = ++requestVersionRef.current
    for (const id of requestIds) {
      pendingIdsRef.current.add(id)
      requestVersionsRef.current.set(id, version)
    }

    setCounterErrorIds((prev) => {
      const next = new Set(prev)
      for (const id of requestIds) next.delete(id)
      return next
    })

    try {
      const result = await apiFetch<CountersResponse>('/api/stats/counters', {
        query: { id: requestIds.join(',') },
      })

      setCountersMap((prev) => {
        const next = { ...prev }
        for (const id of requestIds) {
          if (requestVersionsRef.current.get(id) === version) next[id] = { ...DEFAULT_COUNTERS }
        }
        for (const item of result.data ?? []) {
          if (requestVersionsRef.current.get(item.id) !== version) continue
          next[item.id] = {
            visits: item.visits,
            visitors: item.visitors,
            referers: item.referers,
          }
        }
        return next
      })
    } catch (error) {
      const failedIds = requestIds.filter((id) => requestVersionsRef.current.get(id) === version)
      if (failedIds.length) {
        console.error('Failed to fetch counters:', error)
        setCounterErrorIds((prev) => new Set([...prev, ...failedIds]))
      }
    } finally {
      for (const id of requestIds) {
        if (requestVersionsRef.current.get(id) === version) {
          pendingIdsRef.current.delete(id)
          requestVersionsRef.current.delete(id)
        }
      }
    }
  }, [])

  const resetCounters = useCallback(() => {
    requestVersionRef.current++
    pendingIdsRef.current.clear()
    requestVersionsRef.current.clear()
    setCountersMap({})
    setCounterErrorIds(new Set())
  }, [])

  const retryCounter = useCallback(
    (id: string) => {
      void fetchCounters([id])
    },
    [fetchCounters],
  )

  return {
    countersMap,
    counterErrorIds,
    fetchCounters,
    resetCounters,
    retryCounter,
  }
}
