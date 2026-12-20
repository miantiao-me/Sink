import { retry } from 'es-toolkit/function'
import type { Compilable } from 'kysely'
import type { H3Event } from 'nitro/h3'
import { createError } from 'nitro/h3'

import { compileAnalyticsQuery } from './analytics-sql'
import { getCloudflareEnv } from './bindings'

export async function useWAE<Row extends Record<string, unknown>>(
  event: H3Event,
  query: Compilable<Row>,
) {
  const binding = getCloudflareEnv(event)?.ANALYTICS_SQL
  if (!binding) return { data: [] }

  const request = compileAnalyticsQuery(query)
  try {
    return await retry(() => binding.query<Row>(request), {
      retries: 1,
      delay: 100,
      shouldRetry: (error, attempt) =>
        attempt === 0 &&
        typeof error === 'object' &&
        error !== null &&
        'retryable' in error &&
        error.retryable === true,
    })
  } catch (error) {
    // Binding errors can echo private filter values in error messages.
    const metadata =
      error && typeof error === 'object'
        ? {
            status: 'status' in error ? error.status : undefined,
            code: 'code' in error ? error.code : undefined,
            retryable: 'retryable' in error ? error.retryable : undefined,
          }
        : {}
    console.error('[analytics] ANALYTICS_SQL query failed', metadata)
    throw createError({
      status: 502,
      statusText:
        'Analytics query failed. Verify the ANALYTICS_SQL binding and dataset configuration.',
    })
  }
}
