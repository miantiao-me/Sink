import { retry } from 'es-toolkit/function'
import type { Compilable } from 'kysely'
import type { H3Event } from 'nitro/h3'
import { createError } from 'nitro/h3'

import { getDevAnalyticsCredentials } from '../../config/runtime'
import { getCloudflareEnv } from '../../utils/bindings'
import { compileAnalyticsQuery } from './sql'

export async function executeAnalyticsQuery<Row extends Record<string, unknown>>(
  event: H3Event,
  query: Compilable<Row>,
) {
  const binding = getCloudflareEnv(event)?.ANALYTICS_SQL

  const request = compileAnalyticsQuery(query)
  try {
    if (!binding) {
      // Nitro's local Miniflare runner has no Analytics SQL binding.
      const credentials = import.meta.dev ? getDevAnalyticsCredentials(event) : undefined
      if (!credentials) return { data: [] }
      const response = await fetch(
        `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(credentials.accountId)}/analytics/sql`,
        {
          method: 'POST',
          redirect: 'manual',
          headers: {
            Authorization: `Bearer ${credentials.token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(request),
        },
      )
      if (!response.ok) throw new Error('Analytics SQL request failed')
      return await response.json<AnalyticsSQLResult<Row>>()
    }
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
