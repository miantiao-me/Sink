import { isHttpUrl, normalizeDomain } from '#shared/utils/domain'

const LOOPBACK_HOSTS = new Set(['localhost', '127.0.0.1'])

export function stripTrailingSlashes(value: string): string {
  return value.replace(/\/+$/, '')
}

/**
 * Normalizes a user-supplied Sink instance URL into a canonical origin
 * (`https://example.com` or `http://localhost:7465`). Rejects non-HTTPS
 * remote origins, credentials, paths, queries, and hashes.
 */
export function normalizeInstanceOrigin(raw: string): string | undefined {
  const trimmed = stripTrailingSlashes(raw.trim())
  if (!trimmed || /\s/.test(trimmed)) return undefined

  const hasScheme = trimmed.includes('://')
  const looksLocal = /^(?:localhost|127\.0\.0\.1)(?::\d+)?$/i.test(trimmed)
  const candidate = hasScheme ? trimmed : `${looksLocal ? 'http' : 'https'}://${trimmed}`

  try {
    const parsed = new URL(candidate)
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return undefined
    if (parsed.pathname !== '/' && parsed.pathname !== '') return undefined
    if (!parsed.hostname) return undefined

    const isLoopback = LOOPBACK_HOSTS.has(parsed.hostname.toLowerCase())
    if (parsed.protocol === 'https:') return parsed.origin.toLowerCase()
    if (parsed.protocol === 'http:' && isLoopback) return parsed.origin.toLowerCase()
    return undefined
  } catch {
    return undefined
  }
}

export function toHostPermissionPattern(origin: string): string {
  return `${stripTrailingSlashes(origin)}/*`
}

export function isShortenableTabUrl(url: string | undefined): url is string {
  return Boolean(url && isHttpUrl(url))
}

export function buildShortUrl(instanceOrigin: string, slug: string, domain?: string): string {
  const normalizedOrigin = stripTrailingSlashes(instanceOrigin)
  const cleanSlug = slug.replace(/^\/+/, '')
  const normalizedDomain = domain ? normalizeDomain(domain) : undefined
  if (normalizedDomain) {
    const protocol = normalizedOrigin.startsWith('http://') ? 'http:' : 'https:'
    return `${protocol}//${normalizedDomain}/${cleanSlug}`
  }
  return `${normalizedOrigin}/${cleanSlug}`
}

export function buildDashboardLinkUrl(instanceOrigin: string, slug: string): string {
  return `${stripTrailingSlashes(instanceOrigin)}/dashboard/link?slug=${encodeURIComponent(slug)}`
}

export function buildDashboardHomeUrl(instanceOrigin: string): string {
  return `${stripTrailingSlashes(instanceOrigin)}/dashboard/links`
}

export function getDisplayHost(url: string): string {
  try {
    return new URL(url).host
  } catch {
    return url
  }
}
