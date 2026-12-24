import { useCallback, useEffect, useRef, useState } from 'react'

import { APIError, isAbortError, type LinkStatusFilter, type SinkLink } from '../api/types'
import { useSession } from '../session/provider'
import { useLinksStore } from './provider'

export type RemoteSearchState =
  | { status: 'idle' }
  | { status: 'loading'; query: string }
  | { status: 'refreshing'; query: string; results?: SinkLink[] }
  | { status: 'ready'; query: string; results: SinkLink[] }
  | { status: 'fallback'; query: string }

export function useRemoteLinkSearch({
  query,
  filter,
  refreshNonce,
  instanceKey,
}: {
  query: string
  filter: LinkStatusFilter
  refreshNonce: number
  instanceKey?: string
}): { state: RemoteSearchState; pruneSlug: (slug: string) => void } {
  const { handleAuthFailure } = useSession()
  const { mutationVersion, scope, searchRemote } = useLinksStore()
  const [state, setState] = useState<RemoteSearchState>({ status: 'idle' })
  const abortRef = useRef<AbortController | null>(null)
  const lastRefresh = useRef(refreshNonce)
  const trimmed = query.trim()

  useEffect(() => {
    abortRef.current?.abort()
    setState({ status: 'idle' })
  }, [instanceKey])

  useEffect(() => {
    abortRef.current?.abort()
    const refreshing = lastRefresh.current !== refreshNonce
    lastRefresh.current = refreshNonce
    if (!trimmed) {
      setState({ status: 'idle' })
      return
    }

    const controller = new AbortController()
    abortRef.current = controller
    setState((previous) => {
      if (!refreshing) return { status: 'loading', query: trimmed }
      const results =
        previous.status === 'ready' && previous.query === trimmed ? previous.results : undefined
      return { status: 'refreshing', query: trimmed, results }
    })

    const timer = setTimeout(async () => {
      try {
        const results = await searchRemote({
          query: trimmed,
          status: filter,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setState({ status: 'ready', query: trimmed, results })
      } catch (err) {
        if (isAbortError(err) || controller.signal.aborted) return
        if (err instanceof APIError && err.code === 'unauthorized') {
          handleAuthFailure()
          return
        }
        // Gracefully fall back to local filtering on transient network errors or legacy servers.
        setState({ status: 'fallback', query: trimmed })
      }
    }, 240)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [filter, handleAuthFailure, mutationVersion, refreshNonce, scope, searchRemote, trimmed])

  const pruneSlug = useCallback((slug: string) => {
    const slugKey = slug.trim().toLowerCase()
    setState((prev) =>
      (prev.status === 'ready' || prev.status === 'refreshing') && prev.results
        ? {
            ...prev,
            results: prev.results.filter((item) => item.slug.trim().toLowerCase() !== slugKey),
          }
        : prev,
    )
  }, [])

  return { state, pruneSlug }
}
