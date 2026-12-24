import type { H3Event } from 'nitro/h3'
import { getRequestHost, getRequestProtocol } from 'nitro/h3'

import type { Link } from '#shared/schemas/link'
import { toErrorMessage } from '#shared/utils/error'

import { getRuntimeConfig } from '../config/runtime'
import type { ExpectedLinkVersion } from '../services/link-store/d1'
import {
  d1CreateLink,
  d1CreateLinks,
  d1DeleteLink,
  d1GetActiveLink,
  d1GetActiveLinkVersions,
  d1HasActiveLinkVersion,
  d1UpdateLink,
} from '../services/link-store/d1'
import {
  deleteLinkCache,
  isActiveLinkExpiration,
  putLinkCache,
  readLegacyKvLink,
} from '../services/link-store/kv'
import { getCloudflareContext } from './bindings'

export {
  d1CountLinks as countLinks,
  d1GetAnyLink as getAnyAuthoritativeLink,
  d1GetLinkOwner as getLinkOwner,
  d1GetLinkWithMetadata as getLinkWithMetadata,
  d1IterateAllLinks as iterateAllAuthoritativeLinks,
  d1ListLinks as listLinks,
  d1ListOwners as listOwners,
  d1ListTags as listTags,
  d1SearchLinks as searchLinks,
  d1SetLinkOwner as setLinkOwner,
} from '../services/link-store/d1'
export { insertMigratedKvLink as migrateKvLink } from '../services/link-store/migration'

export function normalizeSlug(event: H3Event, slug: string): string {
  const { caseSensitive } = getRuntimeConfig(event)
  return caseSensitive ? slug : slug.toLowerCase()
}

export function buildShortLink(event: H3Event, slug: string, domain?: string): string {
  return `${getRequestProtocol(event)}://${domain || getRequestHost(event)}/${slug}`
}

async function writeThroughCache(
  event: H3Event,
  link: Link,
  effectiveExpiresAt?: number | null,
): Promise<void> {
  if (!isActiveLinkExpiration(effectiveExpiresAt)) {
    await deleteLinkCache(event, link.slug)
    return
  }
  if (!(await putLinkCache(event, link, effectiveExpiresAt))) return
  if (!(await d1HasActiveLinkVersion(event, link))) await deleteLinkCache(event, link.slug)
}

export async function getLink(
  event: H3Event,
  slug: string,
  cacheTtl?: number,
): Promise<Link | null> {
  const cached = await readLegacyKvLink(event, slug, cacheTtl)
  if (cached.link) return cached.link

  const stored = await d1GetActiveLink(event, slug, { requireCompletedMigration: true })
  if (!stored) return null
  const refill = writeThroughCache(event, stored.link, stored.effectiveExpiresAt).catch(
    async (error: unknown) => {
      console.error({
        event: 'link_cache.operation.failed',
        operation: 'read-through',
        slug,
        error: toErrorMessage(error),
      })
      await deleteLinkCache(event, slug)
    },
  )
  const context = getCloudflareContext(event)?.context
  if (context) context.waitUntil(refill)
  else await refill
  return stored.link
}

export async function getAuthoritativeLink(
  event: H3Event,
  slug: string,
): Promise<{ link: Link; ownerEmail: string | null } | null> {
  const result = await d1GetActiveLink(event, slug)
  return result ? { link: result.link, ownerEmail: result.ownerEmail } : null
}

export async function createLink(event: H3Event, link: Link): Promise<boolean> {
  const result = await d1CreateLink(event, link)
  if (!result.created) return false
  await writeThroughCache(event, link, result.effectiveExpiresAt)
  return true
}

export type CreateLinksResult = { created: boolean } | { error: unknown }

async function writeThroughCaches(
  event: H3Event,
  links: { link: Link; effectiveExpiresAt: number | null }[],
): Promise<void> {
  const cached = (
    await Promise.all(
      links.map(async ({ link, effectiveExpiresAt }) => {
        if (!isActiveLinkExpiration(effectiveExpiresAt)) {
          await deleteLinkCache(event, link.slug)
          return null
        }
        return (await putLinkCache(event, link, effectiveExpiresAt)) ? link : null
      }),
    )
  ).filter((link) => link !== null)
  const currentSlugs = await d1GetActiveLinkVersions(event, cached)
  await Promise.all(
    cached.map(async (link) => {
      if (!currentSlugs.has(link.slug)) await deleteLinkCache(event, link.slug)
    }),
  )
}

export async function createLinks(event: H3Event, links: Link[]): Promise<CreateLinksResult[]> {
  let results: Awaited<ReturnType<typeof d1CreateLinks>>
  try {
    results = await d1CreateLinks(event, links)
  } catch {
    const fallbackResults: CreateLinksResult[] = []
    for (const link of links) {
      try {
        fallbackResults.push({ created: await createLink(event, link) })
      } catch (error) {
        fallbackResults.push({ error })
      }
    }
    return fallbackResults
  }

  const successful = results.flatMap((result, index) =>
    result.created ? [{ link: links[index]!, effectiveExpiresAt: result.effectiveExpiresAt }] : [],
  )
  try {
    await writeThroughCaches(event, successful)
  } catch (error) {
    console.error({
      event: 'link_cache.operation.failed',
      operation: 'bulk-write-through',
      slugs: successful.map((item) => item.link.slug),
      error: toErrorMessage(error),
    })
    await Promise.all(successful.map((item) => deleteLinkCache(event, item.link.slug)))
  }
  return results.map((result) => ({ created: result.created }))
}

export async function updateLink(
  event: H3Event,
  link: Link,
  expected?: ExpectedLinkVersion,
): Promise<boolean> {
  const result = await d1UpdateLink(event, link, expected)
  if (!result.updated) return false
  await writeThroughCache(event, link, result.effectiveExpiresAt)
  return true
}

export async function deleteLink(event: H3Event, slug: string): Promise<boolean> {
  if (!(await d1DeleteLink(event, slug))) return false
  await deleteLinkCache(event, slug)
  return true
}
