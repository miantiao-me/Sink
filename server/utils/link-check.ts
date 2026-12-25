import type { H3Event } from 'nitro/h3'
import { getHeader } from 'nitro/h3'

import type {
  LinkCheckRequest,
  LinkCheckResponse,
  LinkCheckResult,
  LinkCheckTarget,
} from '#shared/types/link-check'
import { toErrorMessage } from '#shared/utils/error'

import { listLinks } from '../services/link-store'
import { fetchRedirects, OutboundPolicyError } from './fetch-redirects'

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
  target: LinkCheckTarget,
  headers: Headers,
  timeoutSeconds: number,
): Promise<LinkCheckResult> {
  const startedAt = Date.now()
  const checkedAt = new Date().toISOString()
  try {
    const response = await fetchRedirects(
      target.url,
      { method: 'GET', headers, signal: AbortSignal.timeout(timeoutSeconds * 1000) },
      (url, init) => fetch(url, init),
    )
    await response.body?.cancel().catch(() => undefined)
    return {
      ...target,
      status: response.status,
      ok: response.status < 400,
      duration: Date.now() - startedAt,
      checkedAt,
    }
  } catch (error) {
    return {
      ...target,
      status: 0,
      ok: false,
      ...(error instanceof OutboundPolicyError
        ? { skipped: true, error: 'URL is not allowed for server-side checking' }
        : { error: toErrorMessage(error, 300) }),
      duration: Date.now() - startedAt,
      checkedAt,
    }
  }
}

export async function checkLinksPage(
  event: H3Event,
  { cursor, limit, timeout }: LinkCheckRequest,
): Promise<LinkCheckResponse> {
  const headers = getSafeHeaders(event)
  const page = await listLinks(event, {
    cursor,
    limit,
    sort: 'az',
    status: 'all',
  })

  return {
    results: await Promise.all(
      page.links.map(({ slug, url }) => checkLink({ slug, url }, headers, timeout)),
    ),
    cursor: page.cursor,
    list_complete: page.list_complete,
  }
}
