const DOMAIN_MAX_LENGTH = 255

export function isHttpUrl(value: string): boolean {
  try {
    const { protocol, hostname } = new URL(value)
    if (!hostname) return false
    return protocol === 'http:' || protocol === 'https:'
  } catch {
    return false
  }
}

/**
 * Normalizes a host or origin string (e.g. `https://Go.Example.com/` or `go.example.com:8787`)
 * into a lowercase host without protocol, path, query, or hash.
 */
export function normalizeDomain(value: string): string | undefined {
  const trimmed = value.trim()
  if (!trimmed || trimmed.length > DOMAIN_MAX_LENGTH || /\s/.test(trimmed)) return undefined

  const hasScheme = trimmed.includes('://')
  const candidate = hasScheme ? trimmed : `https://${trimmed}`

  try {
    const parsed = new URL(candidate)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return undefined
    if (parsed.username || parsed.password || parsed.search || parsed.hash) return undefined
    if (parsed.pathname !== '/' && parsed.pathname !== '') return undefined
    if (!parsed.hostname || parsed.host.length > DOMAIN_MAX_LENGTH) return undefined

    return parsed.host.toLowerCase()
  } catch {
    return undefined
  }
}

/** Parses `NUXT_PUBLIC_DOMAINS` (comma-separated hosts/origins) into unique normalized hosts. */
export function parseConfiguredDomains(raw: unknown): string[] {
  const parts: unknown[] = typeof raw === 'string' ? raw.split(',') : Array.isArray(raw) ? raw : []

  const domains: string[] = []
  const seen = new Set<string>()
  for (const part of parts) {
    if (typeof part !== 'string') continue
    const normalized = normalizeDomain(part)
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized)
      domains.push(normalized)
    }
  }
  return domains
}

/** Keep the original path and fragment, including a query-like fragment in a hash router. */
export function duplicateTarget(input: string) {
  const value = input.trim()
  if (!isHttpUrl(value)) return undefined
  const hash = value.indexOf('#')
  const query = value.indexOf('?')
  if (query < 0 || (hash >= 0 && hash < query)) return value
  return value.slice(0, query) + (hash < 0 ? '' : value.slice(hash))
}

export function buildShortUrl(origin: string, slug: string, domain?: string) {
  const host = domain && normalizeDomain(domain)
  const base = host
    ? `${origin.startsWith('http://') ? 'http' : 'https'}://${host}`
    : origin.replace(/\/+$/, '')
  return `${base}/${slug.replace(/^\/+/, '')}`
}
