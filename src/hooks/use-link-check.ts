import { useCallback, useRef, useState } from 'react'

import { apiFetch } from '@/lib/api'
import type { LinkCheckConfig, LinkCheckResponse, LinkCheckResult } from '@/types'

export type LinkCheckRunResult = 'completed' | 'empty' | 'stopped'

interface LinkCountResponse {
  count: number
}

export function useLinkCheck() {
  const [results, setResults] = useState<LinkCheckResult[]>([])
  const [totalCount, setTotalCount] = useState(0)
  const [loadingLinks, setLoadingLinks] = useState(false)
  const [checking, setChecking] = useState(false)
  const [wasStopped, setWasStopped] = useState(false)

  const checkingRef = useRef(false)
  const stopRequestedRef = useRef(false)
  const totalCountRef = useRef(0)

  const loadLinks = useCallback(async () => {
    setLoadingLinks(true)
    setTotalCount(0)
    totalCountRef.current = 0

    try {
      const { count } = await apiFetch<LinkCountResponse>('/api/link/count', {
        query: { status: 'all' },
      })
      totalCountRef.current = count
      setTotalCount(count)
      setResults([])
      setWasStopped(false)
      return count
    } finally {
      setLoadingLinks(false)
    }
  }, [])

  const startCheck = useCallback(
    async (config: LinkCheckConfig): Promise<LinkCheckRunResult> => {
      if (checkingRef.current) return 'empty'

      let currentTotal = totalCountRef.current
      if (!currentTotal) currentTotal = await loadLinks()

      if (!currentTotal) return 'empty'

      checkingRef.current = true
      setChecking(true)
      stopRequestedRef.current = false
      setWasStopped(false)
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
            totalCountRef.current = seenSlugs.size
            setTotalCount(seenSlugs.size)
            break
          }
          if (!response.cursor)
            throw new Error('Incomplete link check response is missing a cursor')
          cursor = response.cursor
        }

        const stopped = stopRequestedRef.current
        setWasStopped(stopped)
        return stopped ? 'stopped' : 'completed'
      } finally {
        checkingRef.current = false
        setChecking(false)
        stopRequestedRef.current = false
      }
    },
    [loadLinks],
  )

  const stopCheck = useCallback(() => {
    stopRequestedRef.current = true
  }, [])

  const clearResults = useCallback(() => {
    setResults([])
    setWasStopped(false)
  }, [])

  return {
    hasLinks: totalCount > 0,
    totalCount,
    results,
    loadingLinks,
    checking,
    wasStopped,
    loadLinks,
    startCheck,
    stopCheck,
    clearResults,
  }
}
