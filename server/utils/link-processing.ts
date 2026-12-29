import type { H3Event } from 'nitro/h3'
import { createError } from 'nitro/h3'

import { nanoid, SlugSchema, type EditLink, type Link } from '#shared/schemas/link'
import { normalizeDomain } from '#shared/utils/domain'
import { chooseSlug } from '#shared/utils/reserved-slugs'

import { getRuntimeConfig } from '../config/runtime'
import {
  buildShortLink,
  createLink,
  deleteLink,
  getAnyAuthoritativeLink,
  getAuthoritativeLink,
  normalizeSlug,
  updateLink,
} from '../services/link-store'
import { getCloudflareEnv } from './bindings'
import {
  hashLinkPassword,
  normalizeLinkPasswordForStorage,
  sanitizeLinkPassword,
} from './link-password'
import { canAccessLink, isAdmin } from './ownership'
import { deleteLinkAssets } from './r2'
import { isSafeUrl } from './safe-browsing'

const editableOptionalLinkFields = [
  'domain',
  'comment',
  'title',
  'description',
  'image',
  'favicon',
  'apple',
  'google',
  'cloaking',
  'redirectWithQuery',
  'disableOg',
  'proxy',
  'expiration',
  'unsafe',
  'geo',
  'tags',
] as const satisfies readonly (keyof Link)[]

export interface LinkResponse {
  link: Link
  shortLink: string
}

/**
 * Preview instances cap link lifetime instead of rejecting creation outright,
 * so the guard only protects mutations of existing links (edit, delete, bulk
 * import). The write operations below enforce it, and the REST routes call it
 * again up front so a preview instance answers 403 without first validating
 * the request body.
 */
export function assertLinkWritesAllowed(event: H3Event, action: string): void {
  if (getRuntimeConfig(event).public.previewMode) {
    throw createError({
      status: 403,
      statusText: `Preview mode cannot ${action} links.`,
    })
  }
}

/** An explicit `unsafe` flag from the caller wins over the safety lookup. */
async function detectUnsafeLink(event: H3Event, link: Pick<Link, 'url' | 'unsafe'>): Promise<void> {
  if (link.unsafe === undefined && !(await isSafeUrl(event, link.url))) link.unsafe = true
}

export function assertProxyPermission(event: H3Event, link: Pick<Link, 'proxy'>): void {
  if (link.proxy && !isAdmin(event))
    throw createError({
      status: 403,
      statusText: 'Only administrators can configure reverse proxy links',
    })
}

export function suggestSlug(event: H3Event, candidate = '') {
  const { reservedSlugs, slugDefaultLength } = getRuntimeConfig(event).public
  if (SlugSchema.safeParse(candidate).success && !reservedSlugs.includes(candidate.toLowerCase()))
    return normalizeSlug(event, candidate)
  const generated = chooseSlug(nanoid(slugDefaultLength), reservedSlugs)
  if (!generated)
    throw createError({ status: 409, statusText: 'No available slug. Choose a custom slug.' })
  return generated
}

async function prepareIncomingLink(event: H3Event, link: Link): Promise<void> {
  assertProxyPermission(event, link)
  if (link.slug && getRuntimeConfig(event).public.reservedSlugs.includes(link.slug.toLowerCase()))
    throw createError({
      status: 400,
      statusText: 'This slug is reserved. Choose a different slug.',
    })
  link.slug = link.slug ? normalizeSlug(event, link.slug) : suggestSlug(event)
  if (link.domain) link.domain = normalizeDomain(link.domain)
  await detectUnsafeLink(event, link)
}

async function hashNewLinkPassword(link: Link): Promise<void> {
  if (link.password) link.password = await hashLinkPassword(link.password)
}

function buildLinkResponse(event: H3Event, link: Link): LinkResponse {
  return {
    link: sanitizeLinkPassword(link),
    shortLink: buildShortLink(event, link.slug, link.domain),
  }
}

function mergeEditableLink(existingLink: Link, link: EditLink): Link {
  const { password: _password, ...linkWithoutPassword } = link
  const newLink = {
    ...existingLink,
    ...linkWithoutPassword,
    id: existingLink.id,
    createdAt: existingLink.createdAt,
    updatedAt: Math.max(Math.floor(Date.now() / 1000), existingLink.updatedAt + 1),
  }

  for (const field of editableOptionalLinkFields) {
    if (link[field] === undefined) delete newLink[field]
  }

  return newLink
}

/** An empty password clears protection, an absent one keeps the stored hash. */
async function applyEditableLinkPassword(newLink: Link, password?: string): Promise<void> {
  if (password === '') delete newLink.password
  else if (password !== undefined) newLink.password = await hashLinkPassword(password)
  else if (newLink.password)
    newLink.password = await normalizeLinkPasswordForStorage(newLink.password)
}

export async function saveNewLink(event: H3Event, link: Link): Promise<LinkResponse> {
  await prepareIncomingLink(event, link)
  await hashNewLinkPassword(link)

  if (!(await createLink(event, link)))
    throw createError({ status: 409, statusText: 'Link already exists' })

  return buildLinkResponse(event, link)
}

export async function upsertLink(
  event: H3Event,
  link: Link,
): Promise<LinkResponse & { status: 'created' | 'existing' }> {
  await prepareIncomingLink(event, link)

  const existing = await getAuthoritativeLink(event, link.slug)
  if (existing) {
    if (!canAccessLink(event, existing))
      throw createError({ status: 409, statusText: 'Link already exists' })
    return { ...buildLinkResponse(event, existing.link), status: 'existing' }
  }

  await hashNewLinkPassword(link)
  if (await createLink(event, link)) return { ...buildLinkResponse(event, link), status: 'created' }

  // Another writer claimed the slug between the lookup and the insert.
  const raced = await getAuthoritativeLink(event, link.slug)
  if (!raced || !canAccessLink(event, raced))
    throw createError({ status: 409, statusText: 'Link already exists' })

  return { ...buildLinkResponse(event, raced.link), status: 'existing' }
}

export async function replaceLink(event: H3Event, link: EditLink): Promise<LinkResponse> {
  assertLinkWritesAllowed(event, 'edit')
  link.slug = normalizeSlug(event, link.slug)
  if (link.domain) link.domain = normalizeDomain(link.domain)

  const existingLink = await getAnyAuthoritativeLink(event, link.slug)
  if (!existingLink) throw createError({ status: 404, statusText: 'Link not found' })

  if (link.url !== existingLink.url) await detectUnsafeLink(event, link)

  const newLink = mergeEditableLink(existingLink, link)
  assertProxyPermission(event, newLink)
  await applyEditableLinkPassword(newLink, link.password)

  if (
    !(await updateLink(event, newLink, { id: existingLink.id, updatedAt: existingLink.updatedAt }))
  )
    throw createError({ status: 409, statusText: 'Link was modified or replaced' })

  return buildLinkResponse(event, newLink)
}

export async function removeLink(
  event: H3Event,
  slug: string,
  options?: { deleteAssets?: boolean },
): Promise<void> {
  assertLinkWritesAllowed(event, 'delete')
  const normalizedSlug = normalizeSlug(event, slug)
  if (!(await deleteLink(event, normalizedSlug)))
    throw createError({ status: 404, statusText: 'Link not found' })
  if (options?.deleteAssets) await deleteLinkAssets(getCloudflareEnv(event), [normalizedSlug, slug])
}
