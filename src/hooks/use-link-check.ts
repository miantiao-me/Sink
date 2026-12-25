import { useCallback, useRef, useState } from 'react'

import { apiFetch } from '@/lib/api'
import type { LinkCheckConfig, LinkCheckResponse, LinkCheckResult } from '@/types'

export type LinkCheckRunResult = 'completed' | 'empty' | 'stopped'

export type LinkCheckPhase = 'idle' | 'loading' | 'load-error' | 'checking' | 'stopped'

export function useLinkCheck() {
  const [results, setResults] = useState<LinkCheckResult[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [phase, setPhase] = useState<LinkCheckPhase>('loading')
  const stopRequestedRef = useRef(false)
  const phaseRef = useRef<LinkCheckPhase>('loading')

  const updatePhase = useCallback((next: LinkCheckPhase) => {
    phaseRef.current = next
    setPhase(next)
  }, [])

  const loadLinks = useCallback(async () => {
    if (phaseRef.current === 'checking') return
    updatePhase('loading')
    try {
      const { count } = await apiFetch<{ count: number }>('/api/link/count', {
        query: { status: 'all' },
      })
      setTotalCount(count)
      setResults([])
      updatePhase('idle')
    } catch (error) {
      updatePhase('load-error')
      throw error
    }
  }, [updatePhase])

  const startCheck = useCallback(
    async (config: LinkCheckConfig): Promise<LinkCheckRunResult> => {
      if (phaseRef.current === 'loading' || phaseRef.current === 'checking' || !totalCount)
        return 'empty'
      stopRequestedRef.current = false
      updatePhase('checking')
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
        updatePhase(stopRequestedRef.current ? 'stopped' : 'idle')
      }
    },
    [totalCount, updatePhase],
  )

  const stopCheck = useCallback(() => {
    stopRequestedRef.current = true
  }, [])

  const clearResults = useCallback(() => {
    setResults([])
    if (phaseRef.current === 'stopped') updatePhase('idle')
  }, [updatePhase])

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
    reloadLinks: loadLinks,
    startCheck,
    stopCheck,
    clearResults,
    removeResultsBySlugs,
  }
}
