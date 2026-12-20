import { retry } from 'es-toolkit/function'
import type { Compilable } from 'kysely'
import type { H3Event } from 'nitro/h3'
import { createError } from 'nitro/h3'
import { ofetch } from 'ofetch'

import { getRuntimeConfig } from '../config/runtime'
import { compileAnalyticsQuery } from './analytics-sql'
import { getCloudflareEnv } from './bindings'

export async function useWAE<Row extends Record<string, unknown>>(
  event: H3Event,
  query: Compilable<Row>,
) {
  const binding = getCloudflareEnv(event)?.ANALYTICS_SQL
  const { cfAccountId, cfApiToken } = getRuntimeConfig(event)
  if (!binding && (!cfAccountId || !cfApiToken)) return { data: [] }

  const request = compileAnalyticsQuery(query)
  try {
    if (binding) {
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
    }

    return await ofetch<AnalyticsSQLResult<Row>>(
      'https://api.cloudflare.com/client/v4/analytics/sql',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${cfApiToken}` },
        body: { ...request, scope: { accountTag: cfAccountId } },
        retry: 1,
        retryDelay: 100,
      },
    )
  } catch (error) {
    // Both transports can echo private filter values in error messages.
    console.error('[analytics] SQL request failed', {
      transport: binding ? 'binding' : 'http',
      status: error && typeof error === 'object' && 'status' in error ? error.status : undefined,
    })
    throw createError({ status: 502, statusText: 'Analytics query failed' })
  }
}
