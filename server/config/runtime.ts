import { randomBytes } from 'node:crypto'
import process from 'node:process'

import type { H3Event } from 'nitro/h3'

import {
  DEFAULT_KV_BATCH_LIMIT,
  DEFAULT_LIST_QUERY_LIMIT,
  DEFAULT_MAX_URL_LENGTH,
  DEFAULT_SLUG_LENGTH,
  type PublicRuntimeConfig,
} from '#shared/config/app'

import { getCloudflareEnv } from '../utils/bindings'

export interface ServerRuntimeConfig {
  outboundTrustedOrigins: string
  siteToken: string
  cfAccessTeamDomain: string
  cfAccessAud: string
  adminEmails: string
  redirectStatusCode: string
  linkCacheTtl: number
  redirectWithQuery: boolean
  redirectNoStore: boolean
  homeURL: string
  cfAccountId: string
  cfApiToken: string
  dataset: string
  aiModel: string
  aiPrompt: string
  aiOgPrompt: string
  caseSensitive: boolean
  importRequestLimit: number
  listQueryLimit: number
  disableBotAccessLog: boolean
  disableAutoBackup: boolean
  disableOg: boolean
  expiredLinkRetentionDays: string
  notFoundRedirect: string
  safeBrowsingDoh: string
  webhookUrl: string
  webhookSecret: string
  public: PublicRuntimeConfig
}

const DEFAULT_AI_MODEL = '@cf/qwen/qwen3-30b-a3b-fp8'
const DEFAULT_AI_PROMPT = `You are a URL shortening assistant, please shorten the URL provided by the user into a SLUG. The SLUG information should be derived from the URL. Do not make any assumptions beyond the given information. A SLUG is human-readable and should not exceed three words and can be validated using regular expressions {slugRegex} . Only the best one is returned, the format must be JSON reference {"slug": "example-slug"}`
const DEFAULT_AI_OG_PROMPT = `You are an OpenGraph metadata assistant. Use the supplied URL to generate a title and description for an OpenGraph preview. Do not make any assumptions beyond the given information. Only the best one is returned, the format must be JSON reference {"title": "Example Title", "description": "Example description that summarizes the page accurately."}`

let fallbackSiteToken: string | undefined

function getFallbackSiteToken(): string {
  fallbackSiteToken ??= randomBytes(32).toString('base64url')
  return fallbackSiteToken
}

type EnvRecord = Record<string, unknown>

function readRawEnv(env: EnvRecord | undefined, keys: readonly string[]): string | undefined {
  let hasExplicitEmpty = false
  if (env) {
    for (const key of keys) {
      const val = env[key]
      if (typeof val === 'string') {
        if (val !== '') return val
        hasExplicitEmpty = true
      } else if (typeof val === 'number' || typeof val === 'boolean') {
        return String(val)
      }
    }
    if (hasExplicitEmpty) return ''
  }

  const procEnv = process.env as EnvRecord | undefined
  for (const key of keys) {
    const val = procEnv?.[key]
    if (typeof val === 'string' && val !== '') return val
  }
  return undefined
}

function readString(
  env: EnvRecord | undefined,
  keys: readonly string[],
  defaultValue = '',
): string {
  return readRawEnv(env, keys) ?? defaultValue
}

function readBoolean(
  env: EnvRecord | undefined,
  keys: readonly string[],
  defaultValue = false,
): boolean {
  const raw = readRawEnv(env, keys)
  if (raw === undefined || raw === '') return defaultValue
  const normalized = raw.trim().toLowerCase()
  if (normalized === 'true' || normalized === '1') return true
  if (normalized === 'false' || normalized === '0') return false
  return defaultValue
}

function readNumber(
  env: EnvRecord | undefined,
  keys: readonly string[],
  defaultValue: number,
): number {
  const raw = readRawEnv(env, keys)
  if (raw === undefined || raw === '') return defaultValue
  const parsed = Number(raw)
  return Number.isFinite(parsed) ? parsed : defaultValue
}

function keysFor(name: string, includePublicLegacy = false): string[] {
  const keys = [`SINK_${name}`, `NITRO_${name}`]
  if (includePublicLegacy) keys.push(`NUXT_PUBLIC_${name}`)
  keys.push(`NUXT_${name}`)
  return keys
}

export function getRuntimeConfigFromEnv(rawEnv?: unknown): ServerRuntimeConfig {
  const globalEnv = (globalThis as { __env__?: EnvRecord }).__env__
  const env = rawEnv && typeof rawEnv === 'object' ? (rawEnv as EnvRecord) : globalEnv

  const homeURL = readString(env, keysFor('HOME_URL', true), '')
  const publicConfig: PublicRuntimeConfig = {
    previewMode: readBoolean(env, keysFor('PREVIEW_MODE', true), false),
    slugDefaultLength: readNumber(env, keysFor('SLUG_DEFAULT_LENGTH', true), DEFAULT_SLUG_LENGTH),
    kvBatchLimit: readNumber(env, keysFor('KV_BATCH_LIMIT', true), DEFAULT_KV_BATCH_LIMIT),
    maxUrlLength: readNumber(env, keysFor('MAX_URL_LENGTH', true), DEFAULT_MAX_URL_LENGTH),
    homeURL,
    domains: readString(env, keysFor('DOMAINS', true), ''),
    linkProxyEnabled: readBoolean(env, keysFor('LINK_PROXY_ENABLED', true), false),
  }

  return {
    outboundTrustedOrigins: readString(env, keysFor('OUTBOUND_TRUSTED_ORIGINS')),
    siteToken: readString(env, keysFor('SITE_TOKEN')) || getFallbackSiteToken(),
    cfAccessTeamDomain: readString(env, keysFor('CF_ACCESS_TEAM_DOMAIN')),
    cfAccessAud: readString(env, keysFor('CF_ACCESS_AUD')),
    adminEmails: readString(env, keysFor('ADMIN_EMAILS')),
    redirectStatusCode: readString(env, keysFor('REDIRECT_STATUS_CODE'), '301'),
    linkCacheTtl: readNumber(env, keysFor('LINK_CACHE_TTL'), 60),
    redirectWithQuery: readBoolean(env, keysFor('REDIRECT_WITH_QUERY'), false),
    redirectNoStore: readBoolean(env, keysFor('REDIRECT_NO_STORE'), false),
    homeURL,
    cfAccountId: readString(env, keysFor('CF_ACCOUNT_ID')),
    cfApiToken: readString(env, keysFor('CF_API_TOKEN')),
    dataset: readString(env, keysFor('DATASET'), 'sink'),
    aiModel: readString(env, keysFor('AI_MODEL'), DEFAULT_AI_MODEL),
    aiPrompt: readString(env, keysFor('AI_PROMPT'), DEFAULT_AI_PROMPT),
    aiOgPrompt: readString(env, keysFor('AI_OG_PROMPT'), DEFAULT_AI_OG_PROMPT),
    caseSensitive: readBoolean(env, keysFor('CASE_SENSITIVE'), false),
    importRequestLimit: readNumber(env, keysFor('IMPORT_REQUEST_LIMIT'), 100),
    listQueryLimit: readNumber(env, keysFor('LIST_QUERY_LIMIT'), DEFAULT_LIST_QUERY_LIMIT),
    disableBotAccessLog: readBoolean(env, keysFor('DISABLE_BOT_ACCESS_LOG'), false),
    disableAutoBackup: readBoolean(env, keysFor('DISABLE_AUTO_BACKUP'), false),
    disableOg: readBoolean(env, keysFor('DISABLE_OG'), false),
    expiredLinkRetentionDays: readString(env, keysFor('EXPIRED_LINK_RETENTION_DAYS')),
    notFoundRedirect: readString(env, keysFor('NOT_FOUND_REDIRECT')),
    safeBrowsingDoh: readString(env, keysFor('SAFE_BROWSING_DOH')),
    webhookUrl: readString(env, keysFor('WEBHOOK_URL')),
    webhookSecret: readString(env, keysFor('WEBHOOK_SECRET')),
    public: publicConfig,
  }
}

export function getRuntimeConfig(event?: H3Event): ServerRuntimeConfig {
  const cfEnv = event ? getCloudflareEnv(event) : undefined
  return getRuntimeConfigFromEnv(cfEnv)
}
