const DOMAIN_MAX_LENGTH = 255

export function isHttpUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value)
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
  if (typeof raw !== 'string') return []

  const domains: string[] = []
  const seen = new Set<string>()
  for (const part of raw.split(',')) {
    const normalized = normalizeDomain(part)
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized)
      domains.push(normalized)
    }
  }
  return domains
}
