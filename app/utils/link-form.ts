import type { RedirectWithQueryMode, SocialPreviewMode } from '#shared/types/link'
import type { DashboardLink, DashboardLinkFormData } from '@/types/dashboard-links'
import { isMaskedLinkPassword } from '#shared/utils/link-password'
import { date2unix, unix2date } from './time'

function toRedirectWithQueryMode(value?: boolean): RedirectWithQueryMode {
  if (value === true)
    return 'enabled'
  if (value === false)
    return 'disabled'
  return 'default'
}

function fromRedirectWithQueryMode(mode: RedirectWithQueryMode): boolean | undefined {
  if (mode === 'enabled')
    return true
  if (mode === 'disabled')
    return false
  return undefined
}

function toSocialPreviewMode(disableOg?: boolean): SocialPreviewMode {
  if (disableOg === true)
    return 'disable'
  if (disableOg === false)
    return 'allow'
  return 'default'
}

function fromSocialPreviewMode(mode: SocialPreviewMode): boolean | undefined {
  if (mode === 'disable')
    return true
  if (mode === 'allow')
    return false
  return undefined
}

export type LinkUrlValidationError
  = | { kind: 'required' }
    | { kind: 'invalid' }
    | { kind: 'too_long', length: number }

export function getLinkUrlValidationError(
  value: unknown,
  maxUrlLength: number,
  optional = false,
): LinkUrlValidationError | undefined {
  if (typeof value !== 'string')
    return { kind: 'invalid' }

  const url = value.trim()
  if (!url)
    return optional ? undefined : { kind: 'required' }
  if (url.length > maxUrlLength)
    return { kind: 'too_long', length: url.length }

  return URL.canParse(url) ? undefined : { kind: 'invalid' }
}

export function createLinkFormInitialValues(link: Partial<DashboardLink>): DashboardLinkFormData {
  return {
    url: link.url ?? '',
    slug: link.slug ?? '',
    domain: link.domain ?? '',
    comment: link.comment ?? '',
    tags: link.tags ?? [],
    expiration: link.expiration ? unix2date(link.expiration) : undefined,
    google: link.google ?? '',
    apple: link.apple ?? '',
    title: link.title ?? '',
    description: link.description ?? '',
    image: link.image ?? '',
    favicon: link.favicon ?? '',
    cloaking: link.cloaking ?? false,
    redirectWithQuery: toRedirectWithQueryMode(link.redirectWithQuery),
    disableOg: toSocialPreviewMode(link.disableOg),
    proxy: link.proxy ?? false,
    password: link.password ?? '',
    unsafe: link.unsafe ?? false,
    geo: link.geo ? Object.entries(link.geo).map(([country, url]) => ({ country, url })) : [],
  }
}

export function normalizeLinkFormSubmitPayload(value: DashboardLinkFormData, isEdit: boolean) {
  const geo: Record<string, string> = {}
  value.geo?.forEach((route) => {
    const country = route.country.trim().toUpperCase()
    const url = route.url.trim()
    if (country && url)
      geo[country] = url
  })

  let password: string | undefined = value.password
  if (isMaskedLinkPassword(password) || (!isEdit && password === ''))
    password = undefined

  return {
    url: value.url,
    slug: value.slug,
    domain: value.domain || undefined,
    comment: value.comment || undefined,
    tags: value.tags,
    expiration: value.expiration ? date2unix(value.expiration, 'end') : undefined,
    google: value.google || undefined,
    apple: value.apple || undefined,
    title: value.title || undefined,
    description: value.description || undefined,
    image: value.image || undefined,
    favicon: value.favicon || undefined,
    // Exclusivity is enforced by the visible switches; a hidden stored proxy must not rewrite cloaking.
    cloaking: value.cloaking,
    redirectWithQuery: fromRedirectWithQueryMode(value.redirectWithQuery),
    disableOg: fromSocialPreviewMode(value.disableOg),
    proxy: value.proxy,
    password,
    unsafe: isEdit ? value.unsafe : value.unsafe || undefined,
    geo: Object.keys(geo).length > 0 ? geo : undefined,
  }
}
