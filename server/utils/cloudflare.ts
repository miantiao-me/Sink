import type { H3Event } from 'h3'
import type { Compilable } from 'kysely'
import { retry } from 'es-toolkit/function'
import { createError } from 'h3'
import { compileAnalyticsQuery } from './analytics-sql'

export async function useWAE<Row extends Record<string, unknown>>(event: H3Event, query: Compilable<Row>) {
  const binding = event.context.cloudflare?.env.ANALYTICS_SQL
  const { cfAccountId, cfApiToken } = useRuntimeConfig(event)
  if (!binding && (!cfAccountId || !cfApiToken))
    return { data: [] }

  const request = compileAnalyticsQuery(query)
  try {
    if (binding) {
      return await retry(() => binding.query<Row>(request), {
        retries: 1,
        delay: 100,
        shouldRetry: (error, attempt) => attempt === 0
          && typeof error === 'object' && error !== null && 'retryable' in error && error.retryable === true,
      })
    }

    return await $fetch<AnalyticsSQLResult<Row>>('https://api.cloudflare.com/client/v4/analytics/sql', {
      method: 'POST',
      headers: { Authorization: `Bearer ${cfApiToken}` },
      body: { ...request, scope: { accountTag: cfAccountId } },
      retry: 1,
      retryDelay: 100,
    })
  }
  catch (error) {
    // Both transports can echo private filter values in error messages.
    console.error('[analytics] SQL request failed', {
      transport: binding ? 'binding' : 'http',
      status: error && typeof error === 'object' && 'status' in error ? error.status : undefined,
    })
    throw createError({ status: 502, statusText: 'Analytics query failed' })
  }
}
