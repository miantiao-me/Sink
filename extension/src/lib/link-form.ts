import { APP_CONFIG, DEFAULT_MAX_URL_LENGTH } from '#shared/config/app'
import { type EditLink, type Link, LinkFieldsSchema } from '#shared/schemas/link'
import { expiresAfter, type Duration, type RelativeExpiration } from '#shared/utils/expiration'
import { MAX_SLUG_LENGTH } from '#shared/utils/link-search'

import type { MessageKey, Translator } from './i18n'
import { isShortenableTabUrl } from './url'

export type ExpirationPreset = Exclude<RelativeExpiration, Duration> | 'custom' | 'never' | 'keep'

export const EXPIRATION_LABEL_KEYS = {
  keep: 'popup.form.exp_keep',
  '1h': 'popup.form.exp_1h',
  '1y': 'popup.form.exp_1y',
  custom: 'popup.form.exp_custom',
  never: 'popup.form.exp_never',
  '1d': 'popup.form.exp_1d',
  '7d': 'popup.form.exp_7d',
  '30d': 'popup.form.exp_30d',
} satisfies Record<ExpirationPreset, MessageKey>

export interface LinkFormValues {
  url: string
  slug: string
  tags: string
  domain: string
  comment: string
  password: string
  duration?: Duration
  expiration: ExpirationPreset
}

export function shouldShowFieldError(
  meta: { isTouched: boolean; errors: readonly unknown[] },
  submissionAttempts: number,
): boolean {
  return (meta.isTouched || submissionAttempts > 0) && meta.errors.length > 0
}

export function hasFutureExpiration(
  expiration?: number,
  nowSec = Math.floor(Date.now() / 1000),
): boolean {
  return typeof expiration === 'number' && expiration > nowSec
}

export function validateUrl(raw: string, t: Translator, max = DEFAULT_MAX_URL_LENGTH) {
  const url = raw.trim()
  if (!isShortenableTabUrl(url)) return t('popup.validation.url_required')
  if (url.length > max) return t('popup.validation.url_too_long', { max })
}

export function validateSlug(
  raw: string,
  t: Translator,
  reserved: readonly string[] = APP_CONFIG.reserveSlug,
): string | undefined {
  const trimmed = raw.trim()
  if (!trimmed) return undefined
  if (trimmed.length > MAX_SLUG_LENGTH) {
    return t('popup.validation.slug_too_long', { max: MAX_SLUG_LENGTH })
  }
  if (!APP_CONFIG.slugRegex.test(trimmed)) return t('popup.validation.slug_invalid')
  if (reserved.includes(trimmed.toLowerCase())) return t('popup.validation.slug_reserved')
  return undefined
}

function splitTags(raw: string) {
  return raw
    .split(',')
    .map((tag) => tag.trim())
    .filter(Boolean)
}

export function validateTags(raw: string, t: Translator) {
  const result = LinkFieldsSchema.shape.tags.safeParse(splitTags(raw))
  if (!result.success) {
    return t(
      result.error.issues.some((issue) => issue.path.length === 0)
        ? 'popup.validation.tags_too_many'
        : 'popup.validation.tag_too_long',
    )
  }
}

function expirationTime({ expiration: preset, duration }: LinkFormValues, existing?: number) {
  if (preset === 'keep') return existing
  if (preset === 'never') return undefined
  return expiresAfter(preset === 'custom' ? (duration ?? '1h') : preset)
}

export function linkFields(value: LinkFormValues, existing?: number) {
  return {
    url: value.url.trim(),
    domain: value.domain || undefined,
    comment: value.comment.trim() || undefined,
    password: value.password.trim() || undefined,
    expiration: expirationTime(value, existing),
    tags: LinkFieldsSchema.shape.tags.parse(splitTags(value.tags)),
  }
}

export function editPayload(link: Link, value: LinkFormValues): EditLink {
  // PUT replaces optional fields. Keep hidden settings but never send a masked password.
  return {
    slug: link.slug,
    title: link.title,
    description: link.description,
    image: link.image,
    favicon: link.favicon,
    apple: link.apple,
    google: link.google,
    cloaking: link.cloaking,
    redirectWithQuery: link.redirectWithQuery,
    disableOg: link.disableOg,
    proxy: link.proxy,
    unsafe: link.unsafe,
    geo: link.geo,
    ...linkFields(value, link.expiration),
  }
}
