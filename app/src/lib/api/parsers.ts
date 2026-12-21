import {
  APIError,
  type LogEvent,
  type PublicInstanceConfig,
  type SinkLink,
  type TagSummary,
  type VerifyResponse,
} from './types'

export function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value && typeof value === 'object')
}

export function toSafeInt(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.trunc(value)
  }
  if (typeof value === 'string') {
    const parsed = Number.parseInt(value.trim(), 10)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

/** Parses Retry-After header (delta seconds or HTTP-date), clamped to 0.5s–30s. */
export function parseRetryAfterSeconds(header: string | null): number {
  if (!header) return 1
  const trimmed = header.trim()
  const numeric = Number(trimmed)
  if (Number.isFinite(numeric)) {
    return Math.min(Math.max(numeric, 0.5), 30)
  }
  const timestamp = Date.parse(trimmed)
  if (!Number.isNaN(timestamp)) {
    return Math.min(Math.max((timestamp - Date.now()) / 1000, 0.5), 30)
  }
  return 1
}

export function extractErrorDetail(body: unknown): string | undefined {
  if (!isRecord(body)) return undefined
  const nestedDataMessage = isRecord(body.data) ? body.data.message : undefined
  const candidates = [
    nestedDataMessage,
    body.message,
    body.statusText,
    body.statusMessage,
    body.error,
  ]
  for (const candidate of candidates) {
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate.trim()
    }
  }
  return undefined
}

export function extractDataRows(body: unknown): Record<string, unknown>[] {
  if (Array.isArray(body)) {
    return body.filter(isRecord)
  }
  const rows = isRecord(body) ? body.data : undefined
  if (!Array.isArray(rows)) return []
  return rows.filter(isRecord)
}

function optionalString(v: unknown): string | undefined {
  return typeof v === 'string' ? v : undefined
}

function optionalBool(v: unknown): boolean | undefined {
  return typeof v === 'boolean' ? v : undefined
}

function optionalInt(v: unknown): number | undefined {
  return v !== undefined && v !== null ? toSafeInt(v) : undefined
}

function optionalGeo(v: unknown): Record<string, string> | undefined {
  if (!isRecord(v)) return undefined
  const out: Record<string, string> = {}
  for (const [key, val] of Object.entries(v)) {
    const code = key.trim().toUpperCase()
    if (/^[A-Z]{2}$/.test(code) && typeof val === 'string' && val.trim()) {
      out[code] = val.trim()
    }
  }
  return Object.keys(out).length > 0 ? out : undefined
}

export function parseLink(raw: unknown): SinkLink | null {
  if (!isRecord(raw)) return null
  if (typeof raw.id !== 'string' || typeof raw.url !== 'string' || typeof raw.slug !== 'string') {
    return null
  }
  return {
    id: raw.id,
    url: raw.url,
    slug: raw.slug,
    domain: optionalString(raw.domain),
    comment: optionalString(raw.comment),
    expiration: optionalInt(raw.expiration),
    title: optionalString(raw.title),
    description: optionalString(raw.description),
    image: optionalString(raw.image),
    favicon: optionalString(raw.favicon),
    apple: optionalString(raw.apple),
    google: optionalString(raw.google),
    cloaking: optionalBool(raw.cloaking),
    redirectWithQuery: optionalBool(raw.redirectWithQuery),
    disableOg: optionalBool(raw.disableOg),
    proxy: optionalBool(raw.proxy),
    unsafe: optionalBool(raw.unsafe),
    geo: optionalGeo(raw.geo),
    tags: Array.isArray(raw.tags)
      ? raw.tags.filter((t): t is string => typeof t === 'string')
      : undefined,
    password: optionalString(raw.password),
    createdAt: optionalInt(raw.createdAt),
    updatedAt: optionalInt(raw.updatedAt),
  }
}

export const SYNTHETIC_SEARCH_ID_PREFIX = 'slug:'

export function isSyntheticSearchId(id: string): boolean {
  return id.startsWith(SYNTHETIC_SEARCH_ID_PREFIX)
}

/**
 * Parses a row from `GET /api/link/search`, which returns lightweight
 * `LinkSearchItem` objects (`slug`, `url`, optional `domain`, `comment`, `tags`)
 * without an `id` field on Sink / Slite servers.
 */
export function parseSearchLinkItem(raw: unknown): SinkLink | null {
  if (!isRecord(raw)) return null
  if (typeof raw.url !== 'string' || typeof raw.slug !== 'string') {
    return null
  }
  const existingFull = parseLink(raw)
  if (existingFull) return existingFull
  return {
    id: `${SYNTHETIC_SEARCH_ID_PREFIX}${raw.slug}`,
    url: raw.url,
    slug: raw.slug,
    domain: optionalString(raw.domain),
    comment: optionalString(raw.comment),
    tags: Array.isArray(raw.tags)
      ? raw.tags.filter((t): t is string => typeof t === 'string')
      : undefined,
  }
}

export function unwrapLinkEnvelope(data: unknown): SinkLink {
  if (isRecord(data)) {
    const wrapped = parseLink(data.link)
    if (wrapped) return wrapped
    const direct = parseLink(data)
    if (direct) return direct
  }
  throw new APIError('decoding')
}

export function parseTagSummary(raw: unknown): TagSummary | null {
  if (!isRecord(raw) || typeof raw.name !== 'string') return null
  const name = raw.name.trim()
  if (!name) return null
  return { name, count: toSafeInt(raw.count) }
}

export function extractSearchRows(data: unknown): unknown[] | null {
  if (Array.isArray(data)) return data
  if (isRecord(data) && Array.isArray(data.links)) return data.links
  if (isRecord(data) && Array.isArray(data.data)) return data.data
  return null
}

export function isEndpointUnavailableError(
  error: unknown,
  options?: { includeDecoding?: boolean; includeMethodNotAllowed?: boolean },
): boolean {
  if (!(error instanceof APIError)) return false
  if (error.code === 'notFound' || error.statusCode === 501) return true
  if (options?.includeMethodNotAllowed && error.statusCode === 405) return true
  if (options?.includeDecoding && error.code === 'decoding') return true
  return false
}

export function parseVerifyResponse(data: unknown): VerifyResponse {
  if (!isRecord(data)) throw new APIError('decoding')
  return {
    name: optionalString(data.name),
    url: optionalString(data.url),
    authMethod: optionalString(data.authMethod),
    userID: optionalString(data.userID),
    userEmail: optionalString(data.userEmail),
    accessEnabled: optionalBool(data.accessEnabled),
    isAdmin: optionalBool(data.isAdmin),
    disableOg: optionalBool(data.disableOg),
    redirectWithQuery: optionalBool(data.redirectWithQuery),
  }
}

function normalizeConfigDomain(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/+$/, '')
}

export function parsePublicConfig(data: unknown): PublicInstanceConfig | null {
  if (!isRecord(data)) return null
  const rawDomains =
    typeof data.domains === 'string'
      ? data.domains.split(',').map(normalizeConfigDomain).filter(Boolean)
      : Array.isArray(data.domains)
        ? data.domains
            .filter((d): d is string => typeof d === 'string')
            .map(normalizeConfigDomain)
            .filter(Boolean)
        : []
  const slugLen = toSafeInt(data.slugDefaultLength)
  const maxUrlLen = toSafeInt(data.maxUrlLength)
  return {
    previewMode: Boolean(data.previewMode),
    slugDefaultLength: slugLen > 0 ? slugLen : 6,
    maxUrlLength: maxUrlLen >= 256 ? maxUrlLen : 16_384,
    domains: Array.from(new Set(rawDomains)).sort(),
    linkProxyEnabled: Boolean(data.linkProxyEnabled),
  }
}

export function parseLogEvent(raw: unknown, fallbackIndex: number): LogEvent | null {
  if (!isRecord(raw)) return null
  const slug = typeof raw.slug === 'string' ? raw.slug : ''
  const timestamp = toSafeInt(raw.timestamp)
  const id =
    typeof raw.id === 'string' && raw.id.trim().length > 0
      ? raw.id
      : `${timestamp}-${slug}-${fallbackIndex}`
  return {
    id,
    timestamp,
    slug,
    url: typeof raw.url === 'string' ? raw.url : '',
    referer: typeof raw.referer === 'string' ? raw.referer : '',
    country: typeof raw.country === 'string' ? raw.country : '',
    region: typeof raw.region === 'string' ? raw.region : '',
    city: typeof raw.city === 'string' ? raw.city : '',
    os: typeof raw.os === 'string' ? raw.os : '',
    browser: typeof raw.browser === 'string' ? raw.browser : '',
    device: typeof raw.device === 'string' ? raw.device : '',
    deviceType: typeof raw.deviceType === 'string' ? raw.deviceType : '',
    domain: typeof raw.domain === 'string' ? raw.domain : '',
    utm_source: typeof raw.utm_source === 'string' ? raw.utm_source : '',
    utm_campaign: typeof raw.utm_campaign === 'string' ? raw.utm_campaign : '',
    language: typeof raw.language === 'string' ? raw.language : '',
  }
}
