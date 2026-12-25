import { QueryClient } from '@tanstack/react-query'
import { FetchError } from 'ofetch'

function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        retry: (failures, error) => {
          if (failures > 0 || error.name === 'AbortError') return false
          const status =
            error instanceof FetchError
              ? error.response?.status
              : 'status' in error
                ? error.status
                : undefined
          return typeof status !== 'number' || status >= 500 || status === 408
        },
        refetchOnWindowFocus: false,
      },
    },
  })
}

let browserQueryClient: QueryClient | undefined

export function getQueryClient() {
  if (typeof window === 'undefined') return createQueryClient()

  browserQueryClient ??= createQueryClient()
  return browserQueryClient
}
