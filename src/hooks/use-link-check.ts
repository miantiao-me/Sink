import { useCallback, useRef, useState } from 'react'

import { apiFetch } from '@/lib/api'
import type { LinkCheckConfig, LinkCheckResponse, LinkCheckResult } from '@/types'

export type LinkCheckRunResult = 'completed' | 'empty' | 'stopped'

type CheckPhase = 'idle' | 'loading' | 'checking' | 'stopped'

export function useLinkCheck() {
  const [results, setResults] = useState<LinkCheckResult[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [phase, setPhase] = useState<CheckPhase>('loading')
  const stopRequestedRef = useRef(false)
  const busy = useRef(false)

  const loadLinks = useCallback(async () => {
    if (busy.current) return
    busy.current = true
    try {
      const { count } = await apiFetch<{ count: number }>('/api/link/count', {
        query: { status: 'all' },
      })
      setTotalCount(count)
      setResults([])
    } finally {
      busy.current = false
      setPhase('idle')
    }
  }, [])

  const startCheck = useCallback(
    async (config: LinkCheckConfig): Promise<LinkCheckRunResult> => {
      if (busy.current || !totalCount) return 'empty'
      busy.current = true
      stopRequestedRef.current = false
      setPhase('checking')
      setResults([])

      let cursor: string | undefined
      const seenSlugs = new Set<string>()

      try {
        while (!stopRequestedRef.current) {
          const response = await apiFetch<LinkCheckResponse>('/api/link/check', {
            method: 'POST',
            body: {
              cursor,
              limit: config.batchSize,
              timeout: config.timeout,
            },
          })

          const fresh: LinkCheckResult[] = []
          for (const item of response.results) {
            if (seenSlugs.has(item.slug)) continue
            seenSlugs.add(item.slug)
            fresh.push(item)
          }
          if (fresh.length) setResults((prev) => [...prev, ...fresh])

          if (response.list_complete) {
            setTotalCount(seenSlugs.size)
            break
          }
          if (!response.cursor)
            throw new Error('Incomplete link check response is missing a cursor')
          cursor = response.cursor
        }

        return stopRequestedRef.current ? 'stopped' : 'completed'
      } finally {
        busy.current = false
        setPhase(stopRequestedRef.current ? 'stopped' : 'idle')
      }
    },
    [totalCount],
  )

  const stopCheck = useCallback(() => {
    stopRequestedRef.current = true
  }, [])

  const clearResults = useCallback(() => {
    setResults([])
    setPhase((current) => (current === 'stopped' ? 'idle' : current))
  }, [])

  const removeResultsBySlugs = useCallback((slugs: string[]) => {
    if (slugs.length === 0) return
    const removed = new Set(slugs)
    setResults((prev) => prev.filter((item) => !removed.has(item.slug)))
    setTotalCount((prev) => Math.max(0, prev - slugs.length))
  }, [])

  return {
    hasLinks: totalCount > 0,
    totalCount,
    results,
    phase,
    loadLinks,
    reloadLinks: () => {
      setPhase('loading')
      return loadLinks()
    },
    startCheck,
    stopCheck,
    clearResults,
    removeResultsBySlugs,
  }
}
