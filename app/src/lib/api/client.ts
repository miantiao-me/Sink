import { DUPLICATE_CHECK_LIMIT } from '../../../../shared/config/link-defaults'
import { RequestCooldown } from '../../../../shared/utils/rate-limit'
import { getClientTimeZone } from '../formatters'
import { t } from '../i18n'
import {
  extractDataRows,
  extractErrorDetail,
  extractSearchRows,
  isEndpointUnavailableError,
  isRecord,
  parseLink,
  parseLogEvent,
  parsePublicConfig,
  parseSearchLinkItem,
  parseTagSummary,
  parseVerifyResponse,
  toSafeInt,
  unwrapLinkEnvelope,
} from './parsers'
import {
  APIError,
  type CounterRow,
  type HeatmapRow,
  type LinkListResponse,
  type LinkPayload,
  type LinkSortOrder,
  type LinkStatusFilter,
  type LogEvent,
  type MetricRow,
  type OgSuggestion,
  type PublicInstanceConfig,
  type SinkLink,
  type StatsBucket,
  type StatsDimension,
  type StatsFilters,
  type TagSummary,
  type UploadImageResponse,
  type VerifyResponse,
  type ViewDataPoint,
} from './types'

type FetchLike = typeof fetch
type SleepLike = (ms: number, signal?: AbortSignal) => Promise<void>

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new DOMException('Aborted', 'AbortError'))
      return
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    const onAbort = () => {
      clearTimeout(timer)
      reject(new DOMException('Aborted', 'AbortError'))
    }
    signal?.addEventListener('abort', onAbort, { once: true })
  })
}

export interface SinkAPIOptions {
  fetchImpl?: FetchLike
  sleepImpl?: SleepLike
  cfAccessClientId?: string
  cfAccessClientSecret?: string
}

/**
 * REST client for a single self-hosted Sink / Slite instance.
 * Coalesces identical in-flight GETs and retries a throttled read once for short Retry-After windows.
 */
export class SinkAPI {
  readonly baseURL: string
  readonly token: string
  readonly cfAccessClientId?: string
  readonly cfAccessClientSecret?: string
  private readonly fetchImpl: FetchLike
  private readonly sleepImpl: SleepLike
  private readonly cooldown = new RequestCooldown()
  private readonly inFlightGets = new Map<string, Promise<unknown>>()

  constructor(baseURL: string, token: string, options?: SinkAPIOptions) {
    this.baseURL = baseURL.replace(/\/+$/, '')
    this.token = token
    this.cfAccessClientId = options?.cfAccessClientId?.trim() || undefined
    this.cfAccessClientSecret = options?.cfAccessClientSecret?.trim() || undefined
    this.fetchImpl = options?.fetchImpl ?? fetch
    this.sleepImpl = options?.sleepImpl ?? sleep
  }

  private buildAuthHeaders(): Record<string, string> {
    const headers: Record<string, string> = {
      Accept: 'application/json',
    }
    if (this.token) {
      headers.Authorization = `Bearer ${this.token}`
    }
    if (this.cfAccessClientId && this.cfAccessClientSecret) {
      headers['CF-Access-Client-Id'] = this.cfAccessClientId
      headers['CF-Access-Client-Secret'] = this.cfAccessClientSecret
    }
    return headers
  }

  private buildURL(path: string, query?: Record<string, string | number | undefined>): string {
    const url = new URL(`${this.baseURL}/${path.replace(/^\/+/, '')}`)
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v === undefined) continue
        // Sink & Slite explicitly accept empty string for UTM params to filter untagged visits.
        if (v === '' && k !== 'utm_source' && k !== 'utm_campaign') continue
        url.searchParams.set(k, String(v))
      }
    }
    return url.toString()
  }

  private requestJSON(
    method: 'GET' | 'POST' | 'PUT',
    path: string,
    options?: {
      query?: Record<string, string | number | undefined>
      body?: unknown
      signal?: AbortSignal
    },
  ): Promise<unknown> {
    const url = this.buildURL(path, options?.query)
    if (method === 'GET' && !options?.signal) {
      const existing = this.inFlightGets.get(url)
      if (existing) return existing
      const promise = this.performJSON(method, url).finally(() => {
        this.inFlightGets.delete(url)
      })
      this.inFlightGets.set(url, promise)
      return promise
    }
    return this.performJSON(method, url, options?.body, options?.signal)
  }

  private async rawFetch(url: string, init: RequestInit): Promise<Response> {
    const signal = init.signal ?? undefined
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    if (this.cooldown.active) throw statusToAPIError(429)

    let retried = false
    while (true) {
      let response: Response
      try {
        response = await this.fetchImpl(url, init)
      } catch (err) {
        // React Native sometimes reports cancelled requests as a generic network failure.
        if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
        if (err instanceof Error && err.name === 'AbortError') throw err
        throw new APIError('transport')
      }
      if (response.status !== 429) return response

      const alreadyLimited = this.cooldown.active
      const delay = this.cooldown.extend(response.headers.get('Retry-After'))
      // Only the first throttled read may retry. Never replay a write or retry early.
      if (init.method !== 'GET' || retried || alreadyLimited || delay > 30_000) return response
      retried = true
      await this.sleepImpl(delay, signal)
      if (this.cooldown.active) return response
    }
  }

  private async parseJsonResponse(
    response: Response,
    method?: 'GET' | 'POST' | 'PUT',
  ): Promise<unknown> {
    if (!response.ok) {
      const detail = extractErrorDetail(await response.json().catch(() => null))
      throw statusToAPIError(response.status, detail, method)
    }

    const contentType = (response.headers.get('Content-Type') ?? '').toLowerCase()
    const text = await response.text()
    if (!text.trim()) return {}
    if (contentType.includes('text/html') || /^\s*<(?:!doctype|html)\b/i.test(text)) {
      throw new APIError('decoding', {
        detail: t('errors.html_response'),
      })
    }
    try {
      return JSON.parse(text)
    } catch {
      throw new APIError('decoding')
    }
  }

  private async performJSON(
    method: 'GET' | 'POST' | 'PUT',
    url: string,
    body?: unknown,
    signal?: AbortSignal,
  ): Promise<unknown> {
    const headers = this.buildAuthHeaders()
    const serializedBody = body !== undefined ? JSON.stringify(body) : undefined
    if (serializedBody !== undefined) {
      headers['Content-Type'] = 'application/json'
    }

    const response = await this.rawFetch(url, { method, headers, body: serializedBody, signal })
    return this.parseJsonResponse(response, method)
  }

  async verify(signal?: AbortSignal): Promise<VerifyResponse> {
    return parseVerifyResponse(await this.requestJSON('GET', 'api/verify', { signal }))
  }

  async listLinks(params?: {
    limit?: number
    cursor?: string
    status?: LinkStatusFilter
    sort?: LinkSortOrder
    tag?: string
    domain?: string
    signal?: AbortSignal
  }): Promise<LinkListResponse> {
    const data = await this.requestJSON('GET', 'api/link/list', {
      query: {
        limit: params?.limit ?? 100,
        cursor: params?.cursor,
        status: params?.status ?? 'all',
        sort: params?.sort ?? 'newest',
        tag: params?.tag,
        domain: params?.domain,
      },
      signal: params?.signal,
    })
    if (!isRecord(data) || !Array.isArray(data.links)) {
      throw new APIError('decoding')
    }
    return {
      links: data.links.map(parseLink).filter((item): item is SinkLink => item !== null),
      listComplete: Boolean(data.list_complete ?? data.listComplete ?? true),
      cursor: typeof data.cursor === 'string' ? data.cursor : undefined,
    }
  }

  async searchLinks(params: {
    q?: string
    slug?: string
    url?: string
    tag?: string
    domain?: string
    status?: LinkStatusFilter
    limit?: number
    signal?: AbortSignal
  }): Promise<SinkLink[]> {
    const data = await this.requestJSON('GET', 'api/link/search', {
      query: {
        q: params.q,
        slug: params.slug,
        url: params.url,
        tag: params.tag,
        domain: params.domain,
        status: params.status,
        limit: params.limit ?? 50,
      },
      signal: params.signal,
    })
    const rawList = extractSearchRows(data)
    if (!rawList) throw new APIError('decoding')
    return rawList.map(parseSearchLinkItem).filter((item): item is SinkLink => item !== null)
  }

  /**
   * Reads Sink's public runtime configuration (`GET /api/config`) for domains,
   * proxy flag, preview mode, and length limits. Returns `null` on Slite or older
   * Sink deployments that don't expose this route.
   */
  async publicConfig(signal?: AbortSignal): Promise<PublicInstanceConfig | null> {
    try {
      return parsePublicConfig(await this.requestJSON('GET', 'api/config', { signal }))
    } catch (err) {
      if (
        isEndpointUnavailableError(err, { includeDecoding: true, includeMethodNotAllowed: true })
      ) {
        return null
      }
      throw err
    }
  }

  async searchByExactUrl(url: string, signal?: AbortSignal): Promise<SinkLink[]> {
    try {
      const data = await this.requestJSON('POST', 'api/link/search', {
        body: { url, limit: DUPLICATE_CHECK_LIMIT },
        signal,
      })
      const rawList = extractSearchRows(data) ?? []
      return rawList.map(parseSearchLinkItem).filter((item): item is SinkLink => item !== null)
    } catch (err) {
      if (isEndpointUnavailableError(err, { includeMethodNotAllowed: true })) {
        return []
      }
      throw err
    }
  }

  async queryLink(slug: string, signal?: AbortSignal): Promise<SinkLink> {
    const data = await this.requestJSON('GET', 'api/link/query', {
      query: { slug },
      signal,
    })
    return unwrapLinkEnvelope(data)
  }

  async listTags(signal?: AbortSignal): Promise<TagSummary[]> {
    try {
      const data = await this.requestJSON('GET', 'api/link/tags', { signal })
      const rawList = Array.isArray(data)
        ? data
        : isRecord(data) && Array.isArray(data.tags)
          ? data.tags
          : []
      return rawList
        .map(parseTagSummary)
        .filter((item): item is TagSummary => item !== null)
        .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    } catch (err) {
      if (isEndpointUnavailableError(err)) {
        return []
      }
      throw err
    }
  }

  async createLink(payload: LinkPayload): Promise<SinkLink> {
    return unwrapLinkEnvelope(await this.requestJSON('POST', 'api/link/create', { body: payload }))
  }

  async editLink(payload: LinkPayload): Promise<SinkLink> {
    return unwrapLinkEnvelope(await this.requestJSON('PUT', 'api/link/edit', { body: payload }))
  }

  async deleteLink(slug: string, options?: { deleteAssets?: boolean }): Promise<void> {
    await this.requestJSON('POST', 'api/link/delete', {
      body: options?.deleteAssets ? { slug, deleteAssets: true } : { slug },
    })
  }

  async aiSlug(url: string): Promise<string> {
    const data = await this.requestJSON('GET', 'api/link/ai', { query: { url } })
    if (isRecord(data) && typeof data.slug === 'string' && data.slug.trim()) {
      return data.slug.trim()
    }
    throw new APIError('decoding')
  }

  async ogAi(url: string, locale?: string): Promise<OgSuggestion> {
    const data = await this.requestJSON('GET', 'api/link/og-ai', {
      query: { url, locale },
    })
    if (!isRecord(data)) throw new APIError('decoding')
    const title = typeof data.title === 'string' ? data.title.trim() : ''
    const description = typeof data.description === 'string' ? data.description.trim() : ''
    return { title, description }
  }

  async uploadImage(params: {
    uri: string
    fileName: string
    mimeType: string
    slug: string
    kind?: 'image' | 'favicon'
    signal?: AbortSignal
  }): Promise<UploadImageResponse> {
    const form = new FormData()
    form.append('file', {
      uri: params.uri,
      name: params.fileName,
      type: params.mimeType,
    } as unknown as Blob)
    form.append('slug', params.slug)
    if (params.kind) {
      form.append('kind', params.kind)
    }

    const response = await this.rawFetch(this.buildURL('api/upload/image'), {
      method: 'POST',
      headers: this.buildAuthHeaders(),
      body: form,
      signal: params.signal,
    })

    const data = await this.parseJsonResponse(response)
    if (!isRecord(data) || typeof data.url !== 'string' || typeof data.key !== 'string') {
      throw new APIError('decoding')
    }
    return { url: data.url, key: data.key }
  }

  async counters(params?: {
    ids?: string[]
    startAt?: number
    endAt?: number
    filters?: StatsFilters
    signal?: AbortSignal
  }): Promise<CounterRow[]> {
    const data = await this.requestJSON('GET', 'api/stats/counters', {
      query: {
        id: params?.ids?.length ? params.ids.join(',') : undefined,
        startAt: params?.startAt,
        endAt: params?.endAt,
        trafficType: 'regular',
        ...params?.filters,
      },
      signal: params?.signal,
    })
    return extractDataRows(data).map((r) => ({
      id: typeof r.id === 'string' ? r.id : undefined,
      visits: toSafeInt(r.visits),
      visitors: toSafeInt(r.visitors),
      referers: toSafeInt(r.referers),
    }))
  }

  async views(params: {
    unit: StatsBucket
    startAt: number
    endAt: number
    timezone?: string
    id?: string
    filters?: StatsFilters
    signal?: AbortSignal
  }): Promise<ViewDataPoint[]> {
    const data = await this.requestJSON('GET', 'api/stats/views', {
      query: {
        unit: params.unit,
        clientTimezone: params.timezone ?? getClientTimeZone(),
        startAt: params.startAt,
        endAt: params.endAt,
        id: params.id,
        trafficType: 'regular',
        ...params.filters,
      },
      signal: params.signal,
    })
    return extractDataRows(data).map((r) => ({
      time: typeof r.time === 'string' ? r.time : typeof r.time === 'number' ? String(r.time) : '',
      visits: toSafeInt(r.visits),
      visitors: toSafeInt(r.visitors),
    }))
  }

  async metrics(params: {
    type: StatsDimension
    startAt: number
    endAt: number
    limit?: number
    id?: string
    filters?: StatsFilters
    signal?: AbortSignal
  }): Promise<MetricRow[]> {
    const data = await this.requestJSON('GET', 'api/stats/metrics', {
      query: {
        type: params.type,
        startAt: params.startAt,
        endAt: params.endAt,
        limit: params.limit,
        id: params.id,
        trafficType: 'regular',
        ...params.filters,
      },
      signal: params.signal,
    })
    return extractDataRows(data).map((r) => ({
      name: typeof r.name === 'string' ? r.name : typeof r.name === 'number' ? String(r.name) : '',
      count: toSafeInt(r.count),
    }))
  }

  /**
   * 7×24 activity heatmap. Returns `null` when the connected instance doesn't
   * expose `/api/stats/heatmap` (e.g. older Sink / Slite) so the UI hides it.
   */
  async heatmap(params: {
    startAt: number
    endAt: number
    timezone?: string
    id?: string
    filters?: StatsFilters
    signal?: AbortSignal
  }): Promise<HeatmapRow[] | null> {
    try {
      const data = await this.requestJSON('GET', 'api/stats/heatmap', {
        query: {
          clientTimezone: params.timezone ?? getClientTimeZone(),
          startAt: params.startAt,
          endAt: params.endAt,
          id: params.id,
          trafficType: 'regular',
          ...params.filters,
        },
        signal: params.signal,
      })
      return extractDataRows(data).map((r) => ({
        weekday: toSafeInt(r.weekday),
        hour: toSafeInt(r.hour),
        visits: toSafeInt(r.visits),
        visitors: toSafeInt(r.visitors),
      }))
    } catch (err) {
      if (isEndpointUnavailableError(err)) {
        return null
      }
      throw err
    }
  }

  /**
   * Recent access events stream for Live analytics.
   * Returns `null` when the connected instance doesn't expose `/api/logs/events`.
   */
  async logEvents(params?: {
    startAt?: number
    endAt?: number
    limit?: number
    filters?: StatsFilters
    signal?: AbortSignal
  }): Promise<LogEvent[] | null> {
    try {
      const data = await this.requestJSON('GET', 'api/logs/events', {
        query: {
          startAt: params?.startAt,
          endAt: params?.endAt,
          limit: params?.limit ?? 30,
          trafficType: 'regular',
          ...params?.filters,
        },
        signal: params?.signal,
      })
      return extractDataRows(data)
        .map((row, index) => parseLogEvent(row, index))
        .filter((item): item is LogEvent => item !== null)
        .sort((a, b) => b.timestamp - a.timestamp)
    } catch (err) {
      if (isEndpointUnavailableError(err)) {
        return null
      }
      throw err
    }
  }
}

function statusToAPIError(
  statusCode: number,
  detail?: string,
  method?: 'GET' | 'POST' | 'PUT',
): APIError {
  switch (statusCode) {
    case 401:
      return new APIError('unauthorized', { statusCode, detail })
    case 404:
      return new APIError('notFound', { statusCode, detail })
    case 409:
      if (method === 'PUT') {
        return new APIError('conflict', { statusCode, detail })
      }
      return new APIError('slugTaken', { statusCode, detail })
    case 423:
      return new APIError('storageNotReady', { statusCode, detail })
    default:
      return new APIError('httpStatus', { statusCode, detail })
  }
}
