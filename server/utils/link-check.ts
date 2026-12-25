import type { H3Event } from 'nitro/h3'
import { createError, getHeader } from 'nitro/h3'

import type {
  LinkCheckRequest,
  LinkCheckResponse,
  LinkCheckResult,
  LinkProbeResult,
} from '#shared/types/link-check'

import { listLinks } from '../services/link-store'
import { requireCloudflareEnv } from './bindings'

const SAFE_FORWARDED_HEADERS = ['accept-language', 'user-agent'] as const

function getSafeHeaders(event: H3Event): Headers {
  const headers = new Headers()

  for (const name of SAFE_FORWARDED_HEADERS) {
    const value = getHeader(event, name)
    if (value) headers.set(name, value)
  }

  return headers
}

async function checkLink(
  checker: Fetcher,
  target: { slug: string; url: string },
  headers: Headers,
  timeoutSeconds: number,
): Promise<LinkCheckResult> {
  const startedAt = Date.now()
  const checkedAt = new Date().toISOString()
  const response = await checker.fetch('https://link-check.internal/', {
    method: 'POST',
    headers,
    body: JSON.stringify({ url: target.url, timeout: timeoutSeconds }),
  })
  if (!response.ok) throw createError({ status: 502, statusText: 'Link check service failed' })
  const result = await response.json<LinkProbeResult>()
  return { ...result, ...target, duration: Date.now() - startedAt, checkedAt }
}

export async function checkLinksPage(
  event: H3Event,
  { cursor, limit, timeout }: LinkCheckRequest,
): Promise<LinkCheckResponse> {
  const checker = requireCloudflareEnv(event).LINK_CHECK
  if (!checker) throw createError({ status: 503, statusText: 'Link check service is unavailable' })
  const headers = getSafeHeaders(event)
  const page = await listLinks(event, {
    cursor,
    limit,
    sort: 'az',
    status: 'all',
  })

  return {
    results: await Promise.all(
      page.links.map(({ slug, url }) => checkLink(checker, { slug, url }, headers, timeout)),
    ),
    cursor: page.cursor,
    list_complete: page.list_complete,
  }
}
