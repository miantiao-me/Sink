import { isMaskedLinkPassword } from '#shared/utils/link-password'
import type { DashboardLink, DashboardLinkFormData } from '@/types/dashboard-links'

import { date2unix, unix2date } from './time'

export interface LinkFormGlobalDefaults {
  disableOg?: boolean
  redirectWithQuery?: boolean
}

export type LinkUrlValidationError =
  | { kind: 'required' }
  | { kind: 'invalid' }
  | { kind: 'too_long'; length: number }

export function getLinkUrlValidationError(
  value: unknown,
  maxUrlLength: number,
  optional = false,
): LinkUrlValidationError | undefined {
  if (typeof value !== 'string') return { kind: 'invalid' }

  const url = value.trim()
  if (!url) return optional ? undefined : { kind: 'required' }
  if (url.length > maxUrlLength) return { kind: 'too_long', length: url.length }

  return URL.canParse(url) ? undefined : { kind: 'invalid' }
}

export function getInitialLinkAdvancedSections(
  link: Partial<DashboardLink>,
  defaults: LinkFormGlobalDefaults = {},
): string[] {
  const defaultDisableOg = defaults.disableOg ?? false
  const defaultRedirectWithQuery = defaults.redirectWithQuery ?? false
  const hasDisableOgOverride = link.disableOg !== undefined && link.disableOg !== defaultDisableOg
  const hasRedirectWithQueryOverride =
    link.redirectWithQuery !== undefined && link.redirectWithQuery !== defaultRedirectWithQuery

  const sections: string[] = []
  if (link.title || link.description || link.image || link.favicon || hasDisableOgOverride)
    sections.push('og')
  if (link.google || link.apple) sections.push('device')
  if (
    link.expiration ||
    link.cloaking ||
    hasRedirectWithQueryOverride ||
    link.proxy ||
    link.password ||
    link.unsafe
  )
    sections.push('link_settings')
  if (link.geo && Object.keys(link.geo).length) sections.push('geo')
  return sections
}

export function createLinkFormInitialValues(
  link: Partial<DashboardLink>,
  defaults: LinkFormGlobalDefaults = {},
): DashboardLinkFormData {
  const defaultDisableOg = defaults.disableOg ?? false
  const defaultRedirectWithQuery = defaults.redirectWithQuery ?? false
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
    redirectWithQuery: link.redirectWithQuery ?? defaultRedirectWithQuery,
    disableOg: link.disableOg ?? defaultDisableOg,
    proxy: link.proxy ?? false,
    password: link.password ?? '',
    unsafe: link.unsafe ?? false,
    geo: link.geo ? Object.entries(link.geo).map(([country, url]) => ({ country, url })) : [],
  }
}

/** Starting values for a copy of a link: everything the user configured, but no identity. */
export function createDuplicateLinkValues(
  link: DashboardLink,
  now = Math.floor(Date.now() / 1000),
): Partial<DashboardLink> {
  const {
    id: _id,
    slug: _slug,
    createdAt: _createdAt,
    updatedAt: _updatedAt,
    ownerEmail: _ownerEmail,
    // The API only returns a masked password, so there is no value to carry over.
    password: _password,
    expiration,
    ...values
  } = link
  return expiration && expiration > now ? { ...values, expiration } : values
}

export function normalizeLinkFormSubmitPayload(
  value: DashboardLinkFormData,
  isEdit: boolean,
  defaults: LinkFormGlobalDefaults = {},
  originalExpiration?: number,
) {
  const defaultDisableOg = defaults.disableOg ?? false
  const defaultRedirectWithQuery = defaults.redirectWithQuery ?? false
  const geo: Record<string, string> = {}
  value.geo?.forEach((route) => {
    const country = route.country.trim().toUpperCase()
    const url = route.url.trim()
    if (country && url) geo[country] = url
  })

  let password: string | undefined = value.password
  if (isMaskedLinkPassword(password) || (!isEdit && password === '')) password = undefined

  return {
    url: value.url,
    slug: value.slug,
    domain: value.domain || undefined,
    comment: value.comment || undefined,
    tags: value.tags,
    // Preserve exact API timestamps unless the user picked a new calendar date.
    expiration:
      value.expiration && date2unix(value.expiration) === originalExpiration
        ? originalExpiration
        : value.expiration
          ? date2unix(value.expiration, 'end')
          : undefined,
    google: value.google || undefined,
    apple: value.apple || undefined,
    title: value.title || undefined,
    description: value.description || undefined,
    image: value.image || undefined,
    favicon: value.favicon || undefined,
    cloaking: value.cloaking,
    redirectWithQuery:
      value.redirectWithQuery === defaultRedirectWithQuery ? undefined : value.redirectWithQuery,
    disableOg: value.disableOg === defaultDisableOg ? undefined : value.disableOg,
    proxy: value.proxy,
    password,
    unsafe: isEdit ? value.unsafe : value.unsafe || undefined,
    geo: Object.keys(geo).length > 0 ? geo : undefined,
  }
}
