import {
  DEFAULT_MAX_URL_LENGTH,
  DEFAULT_SLUG_LENGTH,
  SLUG_PATTERN,
  RESERVED_SLUGS,
} from './link-defaults'
export { DEFAULT_MAX_URL_LENGTH, DEFAULT_SLUG_LENGTH }
export const APP_CONFIG = {
  title: 'Sink',
  documentation: 'https://docs.sink.cool',
  privacyPolicy: 'https://docs.sink.cool/privacy/',
  github: 'https://github.com/miantiao-me/sink',
  coffee: 'https://sink.cool/coffee',
  twitter: 'https://sink.cool/x',
  telegram: 'https://sink.cool/telegram',
  description: 'A Simple / Speedy / Secure Link Shortener with Analytics, 100% run on Cloudflare.',
  image: 'https://sink.cool/banner.png',
  previewTTL: 300, // 5 minutes
  slugRegex: SLUG_PATTERN,
  reserveSlug: RESERVED_SLUGS,
} as const

export const DEFAULT_KV_BATCH_LIMIT = 50
export const MIN_CONFIGURED_URL_LENGTH = 256
// Leaves room under Cloudflare's 128 KB response-header limit after URL encoding.
export const MAX_CONFIGURED_URL_LENGTH = 24_000
export const DEFAULT_LIST_QUERY_LIMIT = 500

export interface PublicRuntimeConfig {
  reservedSlugs: string[]
  importRequestLimit: number
  caseSensitive: boolean
  previewMode: boolean
  slugDefaultLength: number
  kvBatchLimit: number
  maxUrlLength: number
  homeURL: string
  domains: string
  linkProxyEnabled: boolean
}

export const DEFAULT_PUBLIC_RUNTIME_CONFIG: PublicRuntimeConfig = {
  reservedSlugs: [...RESERVED_SLUGS],
  importRequestLimit: 100,
  caseSensitive: false,
  previewMode: false,
  slugDefaultLength: DEFAULT_SLUG_LENGTH,
  kvBatchLimit: DEFAULT_KV_BATCH_LIMIT,
  maxUrlLength: DEFAULT_MAX_URL_LENGTH,
  homeURL: '',
  domains: '',
  linkProxyEnabled: false,
}

function readProcessEnv(keys: readonly string[]): string | undefined {
  const proc = (globalThis as { process?: { env?: Record<string, string | undefined> } }).process
  if (!proc?.env) return undefined
  for (const key of keys) {
    const value = proc.env[key]
    if (value !== undefined && value !== '') return value
  }
  return undefined
}

export function resolveConfiguredMaxUrlLength(raw?: string): number {
  const rawValue =
    raw ??
    readProcessEnv([
      'SINK_MAX_URL_LENGTH',
      'NITRO_MAX_URL_LENGTH',
      'NUXT_PUBLIC_MAX_URL_LENGTH',
      'NUXT_MAX_URL_LENGTH',
    ])
  const parsed = rawValue === undefined ? DEFAULT_MAX_URL_LENGTH : Number(rawValue)
  if (
    !Number.isSafeInteger(parsed) ||
    parsed < MIN_CONFIGURED_URL_LENGTH ||
    parsed > MAX_CONFIGURED_URL_LENGTH
  ) {
    throw new Error(
      `SINK_MAX_URL_LENGTH must be an integer between ${MIN_CONFIGURED_URL_LENGTH} and ${MAX_CONFIGURED_URL_LENGTH}`,
    )
  }
  return parsed
}

export function resolveConfiguredSlugLength(raw?: string): number {
  const rawValue =
    raw ??
    readProcessEnv([
      'SINK_SLUG_DEFAULT_LENGTH',
      'NITRO_SLUG_DEFAULT_LENGTH',
      'NUXT_PUBLIC_SLUG_DEFAULT_LENGTH',
      'NUXT_SLUG_DEFAULT_LENGTH',
    ])
  const parsed = rawValue === undefined ? DEFAULT_SLUG_LENGTH : Number(rawValue)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : DEFAULT_SLUG_LENGTH
}

export function resolveConfiguredListQueryLimit(raw?: string): number {
  const rawValue =
    raw ??
    readProcessEnv(['SINK_LIST_QUERY_LIMIT', 'NITRO_LIST_QUERY_LIMIT', 'NUXT_LIST_QUERY_LIMIT'])
  const parsed = rawValue === undefined ? DEFAULT_LIST_QUERY_LIMIT : Number(rawValue)
  return Number.isSafeInteger(parsed) && parsed > 0 ? parsed : DEFAULT_LIST_QUERY_LIMIT
}
