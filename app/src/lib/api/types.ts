import { t } from '../i18n'

export interface SinkLink {
  id: string
  url: string
  slug: string
  domain?: string
  comment?: string
  expiration?: number
  title?: string
  description?: string
  image?: string
  favicon?: string
  apple?: string
  google?: string
  cloaking?: boolean
  redirectWithQuery?: boolean
  disableOg?: boolean
  proxy?: boolean
  unsafe?: boolean
  geo?: Record<string, string>
  tags?: string[]
  password?: string
  createdAt?: number
  updatedAt?: number
}

export type LinkStatusFilter = 'active' | 'expired' | 'all'
export type LinkSortOrder = 'newest' | 'oldest' | 'az' | 'za'

export interface LinkListResponse {
  links: SinkLink[]
  listComplete: boolean
  cursor?: string
}

export interface TagSummary {
  name: string
  count: number
}

export interface LinkPayload {
  url: string
  slug?: string
  domain?: string
  comment?: string
  tags?: string[]
  expiration?: number
  title?: string
  description?: string
  image?: string
  favicon?: string
  apple?: string
  google?: string
  cloaking?: boolean
  redirectWithQuery?: boolean
  disableOg?: boolean
  proxy?: boolean
  unsafe?: boolean
  geo?: Record<string, string>
  password?: string
}

export interface PublicInstanceConfig {
  previewMode: boolean
  slugDefaultLength: number
  maxUrlLength: number
  domains: string[]
  linkProxyEnabled: boolean
}

export interface VerifyResponse {
  name?: string
  url?: string
  authMethod?: string
  userID?: string
  userEmail?: string
  accessEnabled?: boolean
  isAdmin?: boolean
  disableOg?: boolean
  redirectWithQuery?: boolean
}

export interface OgSuggestion {
  title: string
  description: string
}

export interface UploadImageResponse {
  url: string
  key: string
}

export interface LinkCounters {
  visits: number
  visitors: number
  referers: number
}

export const ZERO_COUNTERS: LinkCounters = {
  visits: 0,
  visitors: 0,
  referers: 0,
}

export interface CounterRow extends LinkCounters {
  id?: string
}

export type StatsBucket = 'minute' | 'hour' | 'day'
export type StatsRangePreset =
  | 'today'
  | 'last24h'
  | 'thisWeek'
  | 'last7d'
  | 'thisMonth'
  | 'last30d'
  | 'last90d'
  | 'custom'
export type StatsDimension =
  | 'slug'
  | 'country'
  | 'region'
  | 'city'
  | 'referer'
  | 'utm_source'
  | 'utm_campaign'
  | 'device'
  | 'deviceType'
  | 'browser'
  | 'browserType'
  | 'os'
  | 'language'
  | 'timezone'
  | 'domain'

export interface StatsFilters {
  slug?: string
  domain?: string
  country?: string
  region?: string
  city?: string
  referer?: string
  utm_source?: string
  utm_campaign?: string
  device?: string
  deviceType?: string
  browser?: string
  browserType?: string
  os?: string
  language?: string
  timezone?: string
}

export interface ViewDataPoint {
  time: string
  visits: number
  visitors: number
}

export interface MetricRow {
  name: string
  count: number
}

export interface HeatmapRow {
  /** 1 = Monday .. 7 = Sunday (ClickHouse/Analytics Engine toDayOfWeek) */
  weekday: number
  /** 0 .. 23 */
  hour: number
  visits: number
  visitors: number
}

export interface LogEvent {
  id: string
  timestamp: number
  slug: string
  url: string
  referer: string
  country: string
  region: string
  city: string
  os: string
  browser: string
  device: string
  deviceType: string
  domain: string
  utm_source: string
  utm_campaign: string
  language: string
}

export interface SavedInstance {
  id: string
  serverURL: string
  serverDisplay: string
  token: string
  cfAccessClientId?: string
  cfAccessClientSecret?: string
  label?: string
  name?: string
  verifiedUser?: string
  isAdmin?: boolean
  disableOg?: boolean
  redirectWithQuery?: boolean
}

export type APIErrorCode =
  | 'invalidServerURL'
  | 'unauthorized'
  | 'slugTaken'
  | 'conflict'
  | 'storageNotReady'
  | 'notFound'
  | 'httpStatus'
  | 'transport'
  | 'decoding'

export class APIError extends Error {
  readonly code: APIErrorCode
  readonly statusCode?: number
  readonly detail?: string

  constructor(code: APIErrorCode, options?: { statusCode?: number; detail?: string }) {
    const message = formatAPIErrorMessage(code, options)
    super(message)
    this.name = 'APIError'
    this.code = code
    this.statusCode = options?.statusCode
    this.detail = options?.detail
  }

  /** Wording for authenticated screens where the instance is already saved. */
  get inAppMessage(): string {
    if (this.code === 'transport') {
      return t('errors.transport_in_app')
    }
    return this.message
  }
}

function formatAPIErrorMessage(
  code: APIErrorCode,
  options?: { statusCode?: number; detail?: string },
): string {
  switch (code) {
    case 'invalidServerURL':
      return t('errors.invalid_server_url')
    case 'unauthorized':
      return t('errors.unauthorized')
    case 'slugTaken':
      return t('errors.slug_taken')
    case 'conflict':
      return options?.detail ?? t('errors.conflict')
    case 'storageNotReady':
      return t('errors.storage_not_ready')
    case 'notFound':
      return options?.detail ?? t('errors.not_found')
    case 'httpStatus':
      return options?.detail ?? t('errors.http_status', { status: options?.statusCode ?? 0 })
    case 'transport':
      return t('errors.transport')
    case 'decoding':
      return options?.detail ?? t('errors.decoding')
  }
}

export function isAbortError(error: unknown): boolean {
  return error instanceof Error && (error.name === 'AbortError' || error.message === 'Aborted')
}

export function getUserErrorMessage(
  error: unknown,
  fallback: string,
  mode: 'inApp' | 'auth' = 'inApp',
): string {
  if (error instanceof APIError) {
    return mode === 'auth' ? error.message : error.inAppMessage
  }
  return fallback
}

/**
 * Catch handler for optional parallel queries (e.g. previous-period KPIs, heatmap, live logs).
 * Rethrows AbortError and 401 unauthorized so session expiry and cancellation are never swallowed.
 */
export function optionalDataFailure(error: unknown): undefined {
  if (isAbortError(error)) throw error
  if (error instanceof APIError && error.code === 'unauthorized') throw error
  return undefined
}
