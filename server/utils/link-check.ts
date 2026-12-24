import type { H3Event } from 'nitro/h3'
import { getHeader } from 'nitro/h3'

import type { LinkCheckRequest, LinkCheckResponse, LinkCheckResult } from '#shared/types/link-check'
import { toErrorMessage } from '#shared/utils/error'

import { listLinks } from '../services/link-store'
import { isPublicHttpUrl } from './public-url'
import { fetchTrustedTarget } from './trusted-outbound'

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
  event: H3Event,
  target: { slug: string; url: string },
  headers: Headers,
  timeoutSeconds: number,
): Promise<LinkCheckResult> {
  const startedAt = Date.now()
  const checkedAt = new Date().toISOString()
  const link = target

  if (!isPublicHttpUrl(link.url)) {
    return {
      ...link,
      status: 0,
      ok: false,
      error: 'URL is not allowed for server-side checking',
      duration: Date.now() - startedAt,
      checkedAt,
    }
  }

  try {
    const response = await fetchTrustedTarget(event, link.url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(timeoutSeconds * 1000),
    })
    const status = response.status

    if (response.body) await response.body.cancel().catch(() => undefined)

    return {
      ...link,
      status,
      ok: status < 400,
      duration: Date.now() - startedAt,
      checkedAt,
    }
  } catch (error) {
    return {
      ...link,
      status: 0,
      ok: false,
      error: toErrorMessage(error, 300),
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
      page.links.map(({ slug, url }) => checkLink(event, { slug, url }, headers, timeout)),
    ),
    cursor: page.cursor,
    list_complete: page.list_complete,
  }
}
