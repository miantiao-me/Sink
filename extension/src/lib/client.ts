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
import type { LinkListResponse, LinkSearchItem } from '#shared/types/link'
import type { CounterData, ViewDataPoint } from '#shared/types/metrics'
import { LINK_PASSWORD_MASK_PREFIX } from '#shared/utils/link-password'

import type { Translator } from './i18n'
import type { InstanceProfile } from './storage'

export type SinkApiErrorCode =
  | 'unauthorized'
  | 'forbidden'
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

export interface VerifyResponse {
  name: string
  url: string
  authMethod: 'site-token' | 'access-user' | 'access-service'
  userID: string
  userEmail: string
  accessEnabled: boolean
  isAdmin: boolean
  disableOg: boolean
  redirectWithQuery: boolean
}

export type InstanceAuth = Pick<
  InstanceProfile,
  'origin' | 'siteToken' | 'cfAccessClientId' | 'cfAccessClientSecret'
>
export type CreateLinkPayload = Pick<Link, 'url'> &
  Partial<Pick<Link, 'slug' | 'domain' | 'comment' | 'expiration' | 'tags' | 'password'>>
export type ListLinksParams = Partial<
  Pick<
    z.infer<typeof ListLinksQuerySchema>,
    'limit' | 'cursor' | 'sort' | 'tag' | 'domain' | 'status'
  >
>
export type SearchLinksParams = Partial<
  Pick<z.infer<typeof SearchLinksQuerySchema>, 'q' | 'slug' | 'tag' | 'domain' | 'status' | 'limit'>
>
export type CountersQueryParams = Pick<FilterQuery, 'id' | 'slug' | 'domain' | 'startAt' | 'endAt'>
export interface ViewsQueryParams extends CountersQueryParams {
  unit: 'minute' | 'hour' | 'day'
  clientTimezone: string
  startAt: number
  endAt: number
}

export interface CreateLinkResponse {
  link: Link
  shortLink: string
}

export interface CounterRow extends CounterData {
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

  try {
    return await ofetch<T>(path, {
      baseURL: auth.origin.replace(/\/+$/, ''),
      method: options.method ?? 'GET',
      headers,
      query: compactQuery(options.query),
      body: options.body,
      credentials: 'omit',
      timeout: REQUEST_TIMEOUT_MS,
      retry: 0,
      signal: options.signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError' && options.signal?.aborted) {
      throw error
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
    if (error.code === 'unauthorized') return t('error.unauthorized')
    if (error.code === 'forbidden') return t('error.forbidden')
    if (error.code === 'conflict') return t('error.conflict')
    if (error.code === 'network') return t('error.network')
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
  return await requestJson<LinkSearchItem[]>(profile, '/api/link/search', {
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
  return await requestJson<Link>(profile, '/api/link/query', {
    query: { slug },
    signal,
  })
}

export async function searchLinks(
  profile: InstanceAuth,
  params: SearchLinksParams,
  signal?: AbortSignal,
): Promise<LinkSearchItem[]> {
  return await requestJson<LinkSearchItem[]>(profile, '/api/link/search', {
    query: { ...params },
    signal,
  })
}

export async function listLinks(
  profile: InstanceAuth,
  params: ListLinksParams = {},
  signal?: AbortSignal,
): Promise<LinkListResponse> {
  return await requestJson<LinkListResponse>(profile, '/api/link/list', {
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
  profile: InstanceAuth,
  payload: CreateLinkPayload,
  signal?: AbortSignal,
): Promise<CreateLinkResponse> {
  return await requestJson<CreateLinkResponse>(profile, '/api/link/create', {
    method: 'POST',
    body: payload,
    signal,
  })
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
  if (typeof body.password === 'string' && body.password.startsWith(LINK_PASSWORD_MASK_PREFIX)) {
    delete body.password
  }
  return await requestJson<CreateLinkResponse>(profile, '/api/link/edit', {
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
  return await requestJson<{ slug: string }>(profile, '/api/link/ai', {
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
    query: { ...params },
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
    query: { ...params },
    signal,
  })
  return (response.data ?? []).map((row) => ({
    time: row.time,
    visits: Number(row.visits) || 0,
    visitors: Number(row.visitors) || 0,
  }))
}
