import type { H3Event } from 'h3'
import type { Compilable } from 'kysely'

interface FetchErrorLike {
  status?: number
  statusText?: string
  data?: unknown
  response?: {
    status?: number
    statusText?: string
    _data?: unknown
  }
}

function summarizeErrorData(data: unknown): unknown {
  if (typeof data === 'string' && data.length > 500)
    return `${data.slice(0, 500)}…`
  return data
}

export async function useWAE(event: H3Event, query: Compilable) {
  const { cfAccountId, cfApiToken } = useRuntimeConfig(event)
  if (!cfAccountId || !cfApiToken)
    return { data: [] }

  const compiledQuery = compileAnalyticsQuery(query)

  if (import.meta.dev)
    console.info('useWAE', compiledQuery)

  try {
    return await $fetch(`https://api.cloudflare.com/client/v4/accounts/${cfAccountId}/analytics_engine/sql`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${cfApiToken}`,
      },
      body: compiledQuery,
      retry: 1,
      retryDelay: 100, // ms
    })
  }
  catch (error) {
    // Log upstream Analytics Engine error details without exposing credentials or SQL.
    const fetchError = (error && typeof error === 'object' ? error : {}) as FetchErrorLike
    const status = fetchError.response?.status ?? fetchError.status
    const statusText = fetchError.response?.statusText ?? fetchError.statusText
    const data = summarizeErrorData(fetchError.data ?? fetchError.response?._data)

    console.error('[analytics] SQL request failed', {
      status,
      statusText,
      data,
      ...(status === undefined && data === undefined && error instanceof Error ? { message: error.message } : {}),
    })
    throw error
  }
}
