import type {
  SavedInstance,
  SinkLink,
  StatsBucket,
  StatsDimension,
  ViewDataPoint,
} from './api/types'
import { getActiveIntlLocale, t } from './i18n'

const SLUG_ALPHABET = '23456789abcdefghjkmnpqrstuvwxyz'
const URL_IN_TEXT_RE = /https?:\/\/[^\s<>[\]{}"']+/i
const LOCAL_HOST_RE =
  /^(?:localhost|127(?:\.\d{1,3}){3}|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2}|\[::1\]|[^/]+\.(?:local|lan))(?::\d+)?(?:\/|$)/i

const regionDisplayNamesCache = new Map<string, Intl.DisplayNames | null>()
const languageDisplayNamesCache = new Map<string, Intl.DisplayNames | null>()

function getDisplayNames(type: 'region' | 'language'): Intl.DisplayNames | null {
  const locale = getActiveIntlLocale()
  const cache = type === 'region' ? regionDisplayNamesCache : languageDisplayNamesCache
  if (cache.has(locale)) {
    return cache.get(locale) ?? null
  }
  let created: Intl.DisplayNames | null = null
  try {
    if (typeof Intl !== 'undefined' && typeof Intl.DisplayNames === 'function') {
      created = new Intl.DisplayNames([locale], { type })
    }
  } catch {
    // Hermes environments without Intl.DisplayNames fall back to raw codes.
  }
  cache.set(locale, created)
  return created
}

export function normalizeServerURL(input: string): string | null {
  let s = input.trim()
  if (!s) return null
  if (!s.includes('://')) {
    const scheme = LOCAL_HOST_RE.test(s) ? 'http' : 'https'
    s = `${scheme}://${s}`
  }
  try {
    const parsed = new URL(s)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null
    }
    if (!parsed.hostname) return null
    parsed.search = ''
    parsed.hash = ''
    const normalized = parsed.toString().replace(/\/+$/, '')
    return normalized || null
  } catch {
    return null
  }
}

export function isValidDestinationURL(input: string): boolean {
  const s = input.trim()
  if (!s) return false
  try {
    const parsed = new URL(s)
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:') && Boolean(parsed.hostname)
  } catch {
    return false
  }
}

export function extractFirstURL(text: string): string | null {
  const match = text.match(URL_IN_TEXT_RE)
  if (!match) return null
  let cleaned = match[0].replace(/[.,;:!?]+$/, '')
  // Strip unmatched trailing ')' while preserving balanced parentheses (e.g. Wikipedia URLs).
  while (cleaned.endsWith(')')) {
    const opens = (cleaned.match(/\(/g) ?? []).length
    const closes = (cleaned.match(/\)/g) ?? []).length
    if (closes > opens) {
      cleaned = cleaned.slice(0, -1)
    } else {
      break
    }
  }
  cleaned = cleaned.replace(/[.,;:!?]+$/, '')
  return isValidDestinationURL(cleaned) ? cleaned : null
}

export function stripUrlQuery(input: string): string | null {
  const s = input.trim()
  if (!isValidDestinationURL(s)) return null
  try {
    const parsed = new URL(s)
    parsed.search = ''
    parsed.hash = ''
    return parsed.toString()
  } catch {
    return null
  }
}

export function extractInstanceDisplay(url: string): string {
  try {
    const parsed = new URL(url)
    const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')
    return `${parsed.host}${path}`
  } catch {
    return extractHost(url)
  }
}

export function getInstanceTitle(
  instance: Pick<SavedInstance, 'label' | 'name' | 'serverDisplay'>,
): string {
  return instance.label?.trim() || instance.name?.trim() || instance.serverDisplay
}

export function extractHost(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url.replace(/^https?:\/\//i, '').split('/')[0] ?? ''
  }
}

function normalizeHostForCompare(value: string): string {
  return extractHost(value.trim()).toLowerCase().replace(/\/+$/, '')
}

/**
 * Returns true when `url` points to any configured Sink / Slite instance host
 * or custom short-link domain (case-insensitive).
 */
export function isOwnInstanceUrl(url: string, instanceHosts: readonly string[]): boolean {
  const targetHost = normalizeHostForCompare(url)
  if (!targetHost) return false
  return instanceHosts.some((entry) => {
    const normalized = normalizeHostForCompare(entry)
    return Boolean(normalized && normalized === targetHost)
  })
}

export function formatDestinationPreview(url: string): string {
  try {
    const parsed = new URL(url)
    const host = parsed.host.replace(/^www\./i, '')
    const path = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/+$/, '')
    return `${host}${path}`
  } catch {
    return displayShortURL(url)
  }
}

export function buildShortURL(baseURL: string | null, slug: string, domain?: string): string {
  const cleanSlug = slug.replace(/^\/+/, '')
  if (domain && domain.trim()) {
    const normalizedDomain = normalizeServerURL(domain)
    if (normalizedDomain) {
      return `${normalizedDomain}/${cleanSlug}`
    }
  }
  if (!baseURL) return cleanSlug
  const cleanBase = baseURL.replace(/\/+$/, '')
  return `${cleanBase}/${cleanSlug}`
}

export function resolveAssetURL(baseURL: string | null, pathOrUrl?: string): string | null {
  if (!pathOrUrl) return null
  const trimmed = pathOrUrl.trim()
  if (!trimmed) return null
  if (/^https?:\/\//i.test(trimmed)) {
    return isValidDestinationURL(trimmed) ? trimmed : null
  }
  if (!trimmed.startsWith('/') || trimmed.startsWith('//')) return null
  if (!baseURL) return null
  return `${baseURL.replace(/\/+$/, '')}${trimmed}`
}

export function displayShortURL(absoluteURL: string): string {
  return absoluteURL.replace(/^https?:\/\//i, '')
}

export function generateRandomSlug(length = 6): string {
  let out = ''
  for (let i = 0; i < length; i += 1) {
    const idx = Math.floor(Math.random() * SLUG_ALPHABET.length)
    out += SLUG_ALPHABET[idx]
  }
  return out
}

/**
 * Encodes instance credentials into a `sink://connect` URI for pairing another
 * Sink app device (parsed back by `parseConnectQRPayload`).
 */
export function buildConnectQRPayload(serverURL: string, token: string): string {
  const params = new URLSearchParams({
    url: serverURL,
    token,
  })
  return `sink://connect?${params.toString()}`
}

/**
 * Parses QR / pasted connection config from:
 * - `sink://connect?url=...&token=...`
 * - JSON `{ url | server | serverURL, token | siteToken }`
 * - Two lines: `<url>\n<token>`
 */
export function parseConnectQRPayload(raw: string): { serverURL: string; token: string } | null {
  const trimmed = raw.trim()
  if (!trimmed) return null

  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as Record<string, unknown>
      const rawUrl = parsed.url ?? parsed.server ?? parsed.serverURL ?? parsed.host
      const rawToken = parsed.token ?? parsed.siteToken ?? parsed.secret
      if (typeof rawUrl === 'string' && typeof rawToken === 'string') {
        const normalized = normalizeServerURL(rawUrl)
        if (normalized && rawToken.trim()) {
          return { serverURL: normalized, token: rawToken.trim() }
        }
      }
    } catch {
      return null
    }
  }

  try {
    const parsed = new URL(trimmed)
    if (parsed.protocol === 'sink:') {
      const paramUrl =
        parsed.searchParams.get('url') ??
        parsed.searchParams.get('server') ??
        parsed.searchParams.get('host')
      const paramToken = parsed.searchParams.get('token') ?? parsed.searchParams.get('siteToken')
      if (paramUrl && paramToken) {
        const normalized = normalizeServerURL(paramUrl)
        if (normalized && paramToken.trim()) {
          return { serverURL: normalized, token: paramToken.trim() }
        }
      }
    }
  } catch {
    // Not a URL — try two-line format below.
  }

  const lines = trimmed
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
  if (lines.length === 2) {
    const normalized = normalizeServerURL(lines[0])
    if (normalized && lines[1].length >= 4) {
      return { serverURL: normalized, token: lines[1] }
    }
  }

  return null
}

export function normalizeTags(tags: string[]): string[] {
  const unique = new Set<string>()
  for (const raw of tags) {
    const t = raw.trim().toLowerCase()
    if (!t || t.length > 32) continue
    unique.add(t)
    if (unique.size >= 10) break
  }
  return Array.from(unique).sort()
}

export function validateNewTag(
  raw: string,
  existing: string[],
): { ok: true; tag: string | null } | { ok: false; error: string } {
  const tag = raw.trim().toLowerCase()
  if (!tag) return { ok: true, tag: null }
  if (tag.length > 32) {
    return { ok: false, error: t('validation.tag_too_long') }
  }
  if (existing.includes(tag)) {
    return { ok: true, tag: null }
  }
  if (existing.length >= 10) {
    return { ok: false, error: t('validation.tags_max') }
  }
  return { ok: true, tag }
}

export function formatVisitShare(count: number, total: number): string {
  const share = total > 0 ? count / total : 0
  const formatter = new Intl.NumberFormat(getActiveIntlLocale(), {
    style: 'percent',
    maximumFractionDigits: 1,
  })
  return share > 0 && share < 0.001 ? `<${formatter.format(0.001)}` : formatter.format(share)
}

export function formatCompactNumber(value: number): string {
  const abs = Math.abs(value)
  if (abs < 1000) return Math.round(value).toLocaleString(getActiveIntlLocale())
  if (abs < 1_000_000) {
    const n = value / 1000
    return `${trimTrailingZero(n.toFixed(abs < 100_000 ? 1 : 0))}K`
  }
  if (abs < 1_000_000_000) {
    const n = value / 1_000_000
    return `${trimTrailingZero(n.toFixed(abs < 100_000_000 ? 1 : 0))}M`
  }
  return `${trimTrailingZero((value / 1_000_000_000).toFixed(1))}B`
}

function trimTrailingZero(s: string): string {
  return s.endsWith('.0') ? s.slice(0, -2) : s
}

export function formatVisitCount(visits: number): string {
  return visits === 1
    ? t('time.visit_one')
    : t('time.visit_many', { count: formatCompactNumber(visits) })
}

export function formatRowDate(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000)
  const m = d.getMonth() + 1
  const day = d.getDate()
  const y = String(d.getFullYear()).slice(-2)
  return `${m}/${day}/${y}`
}

export function formatRelativeTime(unixSeconds: number, nowMs = Date.now()): string {
  const diffSec = Math.max(0, Math.floor(nowMs / 1000) - unixSeconds)
  if (diffSec < 10) return t('time.just_now')
  if (diffSec < 60) return t('time.seconds_ago', { count: diffSec })
  const mins = Math.floor(diffSec / 60)
  if (mins < 60) return t('time.minutes_ago', { count: mins })
  const hours = Math.floor(mins / 60)
  if (hours < 24) return t('time.hours_ago', { count: hours })
  const days = Math.floor(hours / 24)
  if (days < 7) return t('time.days_ago', { count: days })
  return formatRowDate(unixSeconds)
}

export function formatExpirationStatus(
  expiration?: number,
  nowMs = Date.now(),
): { expired: boolean; label: string } | null {
  if (!expiration || expiration <= 0) return null
  const nowSec = Math.floor(nowMs / 1000)
  if (expiration <= nowSec) {
    return { expired: true, label: t('common.expired') }
  }
  const remainSec = expiration - nowSec
  if (remainSec < 3600) {
    return {
      expired: false,
      label: t('time.minutes_left', {
        count: Math.max(1, Math.ceil(remainSec / 60)),
      }),
    }
  }
  if (remainSec < 86_400) {
    return {
      expired: false,
      label: t('time.hours_left', { count: Math.ceil(remainSec / 3600) }),
    }
  }
  const days = Math.ceil(remainSec / 86_400)
  if (days <= 30) {
    return { expired: false, label: t('time.days_left', { count: days }) }
  }
  return {
    expired: false,
    label: t('time.expires_on', { date: formatRowDate(expiration) }),
  }
}

export function formatDetailTimestamp(unixSeconds: number): string {
  const d = new Date(unixSeconds * 1000)
  return d.toLocaleString(getActiveIntlLocale(), {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  })
}

export function formatCapsuleDate(date: Date, sameYear: boolean): string {
  return date.toLocaleDateString(
    getActiveIntlLocale(),
    sameYear
      ? { month: 'short', day: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' },
  )
}

export function formatChartTooltipDate(date: Date, unit: StatsBucket): string {
  return unit === 'hour' || unit === 'minute'
    ? date.toLocaleString(getActiveIntlLocale(), {
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      })
    : date.toLocaleDateString(getActiveIntlLocale(), {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
}

/**
 * Parses Sink's client-timezone bucket label ("YYYY-MM-DD" or "YYYY-MM-DD HH"
 * or "YYYY-MM-DD HH:mm") in local time to avoid UTC day-shift bugs.
 */
export function parseStatsTime(time: string): Date | null {
  const match = time.trim().match(/^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2})(?::(\d{2}))?)?$/)
  if (!match) return null
  const year = Number(match[1])
  const month = Number(match[2]) - 1
  const day = Number(match[3])
  const hour = match[4] ? Number(match[4]) : 0
  const minute = match[5] ? Number(match[5]) : 0
  const date = new Date(year, month, day, hour, minute, 0, 0)
  return Number.isNaN(date.getTime()) ? null : date
}

export interface ChartPoint extends Record<string, unknown> {
  date: Date
  time: string
  visits: number
  visitors: number
}

/**
 * Converts API views into Bklit chart rows, synthesizing a flat zero line
 * spanning the selected range when the server returns no visits.
 */
export function buildChartPoints(
  views: ViewDataPoint[],
  range: { start: number; end: number },
  unit: StatsBucket,
): ChartPoint[] {
  const parsed: ChartPoint[] = []
  for (const row of views) {
    const date = parseStatsTime(row.time)
    if (!date) continue
    parsed.push({
      date,
      time: row.time,
      visits: row.visits,
      visitors: row.visitors,
    })
  }
  if (parsed.length > 0) {
    if (parsed.length === 1) {
      // Bklit AreaChart needs >=2 points to draw a continuous stroke cleanly.
      const only = parsed[0]
      const stepMs = unit === 'minute' ? 60_000 : unit === 'hour' ? 3600_000 : 86_400_000
      const before = new Date(only.date.getTime() - stepMs)
      return [{ date: before, time: '', visits: 0, visitors: 0 }, only]
    }
    return parsed
  }
  const startDate = new Date(range.start * 1000)
  const endDate = new Date(Math.max(range.end, range.start + 3600) * 1000)
  return [
    { date: startDate, time: '', visits: 0, visitors: 0 },
    { date: endDate, time: '', visits: 0, visitors: 0 },
  ]
}

export function countryFlag(code: string): string {
  const clean = code.trim().toUpperCase()
  if (!/^[A-Z]{2}$/.test(clean)) return '🌐'
  const base = 127397
  return String.fromCodePoint(base + clean.charCodeAt(0), base + clean.charCodeAt(1))
}

export function formatDimensionName(rawName: string, dimension: StatsDimension): string {
  const trimmed = rawName.trim()
  if (dimension === 'slug') {
    return trimmed ? `/${trimmed.replace(/^\/+/, '')}` : t('common.unknown')
  }
  if (dimension === 'referer') {
    if (!trimmed) return t('analytics.dimension.none')
    if (trimmed === 'direct' || trimmed === 'none') {
      return t('common.direct')
    }
    return trimmed
  }
  if (dimension === 'country') {
    if (!trimmed) return t('common.unknown')
    if (/^[A-Za-z]{2}$/.test(trimmed)) {
      const code = trimmed.toUpperCase()
      try {
        return getDisplayNames('region')?.of(code) ?? code
      } catch {
        return code
      }
    }
    return trimmed
  }
  if (dimension === 'language') {
    if (!trimmed) return t('common.unknown')
    try {
      return getDisplayNames('language')?.of(trimmed) ?? trimmed
    } catch {
      return trimmed
    }
  }
  if (dimension === 'deviceType') {
    if (!trimmed) return t('common.unknown')
    return trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
  }
  return trimmed || t('common.unknown')
}

export function getClientTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'Etc/UTC'
  } catch {
    return 'Etc/UTC'
  }
}

export function filterLinksByQuery(links: SinkLink[], query: string): SinkLink[] {
  const q = query.trim().toLowerCase()
  if (!q) return links
  return links.filter(
    (link) =>
      link.slug.toLowerCase().includes(q) ||
      link.url.toLowerCase().includes(q) ||
      (link.comment?.toLowerCase().includes(q) ?? false) ||
      (link.title?.toLowerCase().includes(q) ?? false) ||
      (link.domain?.toLowerCase().includes(q) ?? false) ||
      (link.tags?.some((t) => t.toLowerCase().includes(q)) ?? false),
  )
}
