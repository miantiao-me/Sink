import { FetchError, ofetch } from 'ofetch'
import type { z } from 'zod'

import type { PublicRuntimeConfig } from '#shared/config/app'
import { DEFAULT_PUBLIC_RUNTIME_CONFIG } from '#shared/config/app'
import type {
  EditLink,
  Link,
  ListLinksQuerySchema,
  SearchLinksQuerySchema,
} from '#shared/schemas/link'
import type { FilterQuery } from '#shared/schemas/query'
import type { VerifyResponse } from '#shared/types/auth'
import type { LinkListResponse, LinkSearchItem } from '#shared/types/link'
import type { CounterData, ViewDataPoint } from '#shared/types/metrics'
import { RateLimitError, runApiRequest } from '#shared/utils/api-requests'
import { isMaskedLinkPassword } from '#shared/utils/link-password'

import type { Translator } from './i18n'
import type { InstanceProfile } from './storage'
import { buildShortUrl, stripTrailingSlashes } from './url'

type SinkApiErrorCode =
  | 'unauthorized'
  | 'forbidden'
  | 'access'
  | 'not_found'
  | 'conflict'
  | 'validation'
  | 'not_implemented'
  | 'network'
  | 'server'

export class SinkApiError extends Error {
  readonly code: SinkApiErrorCode
  readonly status?: number

  constructor(code: SinkApiErrorCode, message: string, status?: number) {
    super(message)
    this.name = 'SinkApiError'
    this.code = code
    this.status = status
  }
}

type InstanceAuth = Pick<
  InstanceProfile,
  'origin' | 'siteToken' | 'cfAccessClientId' | 'cfAccessClientSecret'
>
type CreateLinkPayload = Pick<Link, 'url'> &
  Partial<Pick<Link, 'slug' | 'domain' | 'comment' | 'expiration' | 'tags' | 'password'>>
type ListLinksParams = Partial<
  Pick<
    z.infer<typeof ListLinksQuerySchema>,
    'limit' | 'cursor' | 'sort' | 'tag' | 'domain' | 'status'
  >
>
type SearchLinksParams = Partial<
  Pick<z.infer<typeof SearchLinksQuerySchema>, 'q' | 'slug' | 'tag' | 'domain' | 'status' | 'limit'>
>
type CountersQueryParams = Pick<FilterQuery, 'id' | 'slug' | 'domain' | 'startAt' | 'endAt'>
interface ViewsQueryParams extends CountersQueryParams {
  unit: 'minute' | 'hour' | 'day'
  clientTimezone: string
  startAt: number
  endAt: number
}

interface CreateLinkResponse {
  link: Link
  shortLink: string
}

interface CounterRow extends CounterData {
  id?: string
}

export interface TagCount {
  name: string
  count: number
}

const REQUEST_TIMEOUT_MS = 15_000

function mapStatusToErrorCode(status: number): SinkApiErrorCode {
  switch (status) {
    case 401:
      return 'unauthorized'
    case 403:
      return 'forbidden'
    case 404:
      return 'not_found'
    case 409:
      return 'conflict'
    case 400:
    case 422:
      return 'validation'
    case 501:
      return 'not_implemented'
    default:
      return 'server'
  }
}

function extractFetchErrorMessage(error: FetchError): string {
  const data = error.data as
    | { statusMessage?: string; message?: string; statusText?: string }
    | undefined
  return (
    data?.statusMessage || data?.message || data?.statusText || error.statusMessage || error.message
  )
}

function compactQuery(
  query?: Record<string, string | number | undefined>,
): Record<string, string | number> | undefined {
  if (!query) return undefined
  const entries = Object.entries(query).filter(
    (entry): entry is [string, string | number] => entry[1] !== undefined && entry[1] !== '',
  )
  return entries.length > 0 ? Object.fromEntries(entries) : undefined
}

async function requestJson<T>(
  auth: Omit<InstanceAuth, 'siteToken'> & { siteToken?: string },
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE'
    query?: Record<string, string | number | undefined>
    body?: Record<string, unknown>
    signal?: AbortSignal
    timeoutMs?: number
  } = {},
): Promise<T> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'X-Requested-With': 'XMLHttpRequest',
  }
  if (auth.siteToken) headers.Authorization = `Bearer ${auth.siteToken}`
  if (auth.cfAccessClientId && auth.cfAccessClientSecret) {
    headers['CF-Access-Client-Id'] = auth.cfAccessClientId
    headers['CF-Access-Client-Secret'] = auth.cfAccessClientSecret
  }

  // ofetch ignores `timeout` whenever a caller supplies `signal`, and wraps AbortError in FetchError.
  // Combine both signals explicitly so caller cancellations rethrow while timeouts map to 'network'.
  const timeoutSignal = AbortSignal.timeout(options.timeoutMs ?? REQUEST_TIMEOUT_MS)
  const signal = options.signal ? AbortSignal.any([options.signal, timeoutSignal]) : timeoutSignal

  try {
    return await runApiRequest(stripTrailingSlashes(auth.origin), path, signal, () =>
      ofetch<T>(path, {
        baseURL: stripTrailingSlashes(auth.origin),
        method: options.method ?? 'GET',
        headers,
        query: compactQuery(options.query),
        body: options.body,
        credentials: 'omit',
        redirect: 'manual',
        onResponse({ response }) {
          if (response.status === 429) return
          if (
            response.type === 'opaqueredirect' ||
            (response.status >= 300 && response.status < 400) ||
            response.headers.get('content-type')?.includes('text/html')
          ) {
            throw new SinkApiError('access', 'Expected a Sink API response')
          }
        },
        retry: 0,
        signal,
      }),
    )
  } catch (error) {
    if (error instanceof RateLimitError)
      throw new SinkApiError('server', error.message, error.status)
    if (error instanceof SinkApiError) throw error
    if (options.signal?.aborted) {
      throw options.signal.reason ?? error
    }
    if (timeoutSignal.aborted) {
      throw new SinkApiError('network', 'Request timed out')
    }
    if (error instanceof FetchError && error.response) {
      throw new SinkApiError(
        mapStatusToErrorCode(error.response.status),
        extractFetchErrorMessage(error),
        error.response.status,
      )
    }
    throw new SinkApiError(
      'network',
      error instanceof Error ? error.message : 'Unable to reach Sink instance',
    )
  }
}

export function formatSinkError(error: unknown, t: Translator): string {
  if (error instanceof SinkApiError) {
    if (error.status === 429) return t('error.rate_limited')
    if (error.code === 'unauthorized') return t('error.unauthorized')
    if (error.code === 'access') return t('error.access')
    if (error.code === 'forbidden') return t('error.forbidden')
    if (error.code === 'not_found') return t('error.not_found')
    if (error.code === 'conflict') return t('error.conflict')
    if (error.code === 'network') return t('error.network')
    if (error.code === 'server') return t('error.server')
    if (error.message) return error.message
  }
  if (error instanceof Error && error.message) return error.message
  return t('error.generic')
}

export async function verifyInstance(
  auth: InstanceAuth,
  signal?: AbortSignal,
): Promise<{ verify: VerifyResponse; config: PublicRuntimeConfig }> {
  const { origin, cfAccessClientId, cfAccessClientSecret } = auth
  const [verify, rawConfig] = await Promise.all([
    requestJson<VerifyResponse>(auth, '/api/verify', { signal }),
    requestJson<Partial<PublicRuntimeConfig>>(
      { origin, cfAccessClientId, cfAccessClientSecret },
      '/api/config',
      { signal },
    ).catch(() => ({})),
  ])

  return {
    verify,
    config: { ...DEFAULT_PUBLIC_RUNTIME_CONFIG, ...rawConfig },
  }
}

export async function searchLinksByExactUrl(
  profile: InstanceAuth,
  url: string,
  limit = 5,
  signal?: AbortSignal,
): Promise<LinkSearchItem[]> {
  return requestJson<LinkSearchItem[]>(profile, '/api/link/search', {
    method: 'POST',
    body: { url, limit },
    signal,
  })
}

export async function queryLinkBySlug(
  profile: InstanceAuth,
  slug: string,
  signal?: AbortSignal,
): Promise<Link> {
  return requestJson<Link>(profile, '/api/link/query', {
    query: { slug },
    signal,
  })
}

export async function searchLinks(
  profile: InstanceAuth,
  params: SearchLinksParams,
  signal?: AbortSignal,
): Promise<LinkSearchItem[]> {
  return requestJson<LinkSearchItem[]>(profile, '/api/link/search', {
    query: { ...params },
    signal,
  })
}

export async function listLinks(
  profile: InstanceAuth,
  params: ListLinksParams = {},
  signal?: AbortSignal,
): Promise<LinkListResponse> {
  return requestJson<LinkListResponse>(profile, '/api/link/list', {
    query: {
      limit: params.limit ?? 30,
      cursor: params.cursor,
      sort: params.sort ?? 'newest',
      tag: params.tag,
      domain: params.domain,
      status: params.status ?? 'active',
    },
    signal,
  })
}

export async function createLink(
  profile: InstanceAuth & Pick<InstanceProfile, 'disableOg' | 'redirectWithQuery'>,
  payload: CreateLinkPayload,
  signal?: AbortSignal,
): Promise<CreateLinkResponse> {
  const response = await requestJson<CreateLinkResponse>(profile, '/api/link/create', {
    method: 'POST',
    body: {
      ...payload,
      disableOg: profile.disableOg,
      redirectWithQuery: profile.redirectWithQuery,
    },
    signal,
  })
  return {
    ...response,
    shortLink:
      response.shortLink || buildShortUrl(profile.origin, response.link.slug, response.link.domain),
  }
}

/**
 * Updates an existing link via PUT /api/link/edit.
 * Callers must pass all preserved optional fields from the authoritative record
 * (excluding any masked password value) because the endpoint replaces optional fields.
 */
export async function editLink(
  profile: InstanceAuth,
  payload: EditLink,
  signal?: AbortSignal,
): Promise<CreateLinkResponse> {
  const body: Record<string, unknown> = { ...payload }
  if (typeof body.password === 'string' && isMaskedLinkPassword(body.password)) {
    delete body.password
  }
  return requestJson<CreateLinkResponse>(profile, '/api/link/edit', {
    method: 'PUT',
    body,
    signal,
  })
}

export async function deleteLink(
  profile: InstanceAuth,
  slug: string,
  signal?: AbortSignal,
): Promise<void> {
  await requestJson<void>(profile, '/api/link/delete', {
    method: 'POST',
    body: { slug, deleteAssets: false },
    signal,
  })
}

export async function generateAiSlug(
  profile: InstanceAuth,
  url: string,
  signal?: AbortSignal,
): Promise<{ slug: string }> {
  return requestJson<{ slug: string }>(profile, '/api/link/ai', {
    query: { url },
    signal,
  })
}

export async function listTags(profile: InstanceAuth, signal?: AbortSignal): Promise<TagCount[]> {
  const rows = await requestJson<Array<TagCount | string>>(profile, '/api/link/tags', { signal })
  return rows.map((row) =>
    typeof row === 'string'
      ? { name: row, count: 0 }
      : { name: row.name, count: Number(row.count) || 0 },
  )
}

export async function getLinkCounters(
  profile: InstanceAuth,
  params: CountersQueryParams,
  signal?: AbortSignal,
): Promise<CounterRow[]> {
  const response = await requestJson<{ data?: CounterRow[] }>(profile, '/api/stats/counters', {
    query: { trafficType: 'regular', ...params },
    signal,
  })
  return (response.data ?? []).map((row) => ({
    ...row,
    visits: Number(row.visits) || 0,
    visitors: Number(row.visitors) || 0,
    referers: Number(row.referers) || 0,
  }))
}

export async function getLinkViews(
  profile: InstanceAuth,
  params: ViewsQueryParams,
  signal?: AbortSignal,
): Promise<ViewDataPoint[]> {
  const response = await requestJson<{ data?: ViewDataPoint[] }>(profile, '/api/stats/views', {
    query: { trafficType: 'regular', ...params },
    signal,
  })
  return (response.data ?? []).map((row) => ({
    time: row.time,
    visits: Number(row.visits) || 0,
    visitors: Number(row.visitors) || 0,
  }))
}
