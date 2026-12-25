import { useCallback, useEffect, useRef, useState } from 'react'

export type SearchStatus = 'idle' | 'loading' | 'success' | 'error'

export interface SearchState<TResult> {
  status: SearchStatus
  results: TResult[]
}

export interface UseDebouncedSearchOptions<TResult> {
  search: (query: string, signal: AbortSignal) => Promise<TResult[]>
  delay?: number
  allowEmpty?: boolean
}

export interface UseDebouncedSearchResult<TResult> extends SearchState<TResult> {
  query: string
  searchFor: (value: string) => void
  reset: () => void
  retry: () => void
}

export function useDebouncedSearch<TResult>({
  search,
  delay = 300,
  allowEmpty = false,
}: UseDebouncedSearchOptions<TResult>): UseDebouncedSearchResult<TResult> {
  const [state, setState] = useState<SearchState<TResult>>({ status: 'idle', results: [] })
  const [query, setQuery] = useState('')
  const controllerRef = useRef<AbortController | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const generationRef = useRef(0)

  const cancelPending = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
    generationRef.current++
    controllerRef.current?.abort()
    controllerRef.current = null
  }, [])

  const runSearch = useCallback(
    async (nextQuery: string) => {
      const controller = new AbortController()
      controllerRef.current = controller
      const generation = ++generationRef.current

      try {
        const results = await search(nextQuery, controller.signal)
        if (!controller.signal.aborted && generation === generationRef.current) {
          setState({ status: 'success', results })
        }
      } catch {
        if (!controller.signal.aborted && generation === generationRef.current) {
          setState({ status: 'error', results: [] })
        }
      } finally {
        if (controllerRef.current === controller && generation === generationRef.current) {
          controllerRef.current = null
        }
      }
    },
    [search],
  )

  const searchFor = useCallback(
    (value: string) => {
      cancelPending()
      const nextQuery = value.trim()
      setQuery(nextQuery)

      if (!nextQuery && !allowEmpty) {
        setState({ status: 'idle', results: [] })
        return
      }

      setState({ status: 'loading', results: [] })
      timerRef.current = setTimeout(() => {
        timerRef.current = null
        void runSearch(nextQuery)
      }, delay)
    },
    [allowEmpty, cancelPending, delay, runSearch],
  )

  const reset = useCallback(() => {
    cancelPending()
    setQuery('')
    setState({ status: 'idle', results: [] })
  }, [cancelPending])

  const retry = useCallback(() => {
    if (query || allowEmpty) searchFor(query)
  }, [allowEmpty, query, searchFor])

  useEffect(() => cancelPending, [cancelPending])

  return { ...state, query, searchFor, reset, retry }
}
