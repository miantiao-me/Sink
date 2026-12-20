import { desc, eq } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import type { H3Event } from 'nitro/h3'
import { createError } from 'nitro/h3'

import type { Link } from '#shared/schemas/link'
import type { LinkMigrationMarker } from '#shared/schemas/link-migration'

import { linkMigrationRuns } from '../../database/schema'
import { requireCloudflareEnv, requireD1Database } from '../../utils/bindings'
import { buildD1LinkValues } from './d1'

export async function readCompletedLinkMigrationMarker(
  env: Cloudflare.Env,
): Promise<LinkMigrationMarker | null> {
  const [run] = await drizzle(requireD1Database(env))
    .select({
      scanned: linkMigrationRuns.scanned,
      inserted: linkMigrationRuns.inserted,
      skipped: linkMigrationRuns.skipped,
      expired: linkMigrationRuns.expired,
      updatedAt: linkMigrationRuns.updatedAt,
    })
    .from(linkMigrationRuns)
    .where(eq(linkMigrationRuns.status, 'completed'))
    .orderBy(
      desc(linkMigrationRuns.updatedAt),
      desc(linkMigrationRuns.createdAt),
      desc(linkMigrationRuns.id),
    )
    .limit(1)

  if (!run) return null

  return {
    version: 1,
    completedAt: new Date(run.updatedAt * 1000).toISOString(),
    scanned: run.scanned,
    inserted: run.inserted,
    skipped: run.skipped,
    expired: run.expired,
  }
}

/**
 * Guards link reads and writes until the KV-to-D1 migration has completed, so
 * callers never operate on a store that is not yet authoritative.
 */
export async function assertLinkStoreReady(event: H3Event): Promise<void> {
  if (await readCompletedLinkMigrationMarker(requireCloudflareEnv(event))) return

  throw createError({
    status: 423,
    statusText: 'Link migration is required',
  })
}

export async function insertMigratedKvLink(
  event: H3Event,
  link: Link,
  effectiveExpiresAt?: number,
): Promise<boolean> {
  const values = buildD1LinkValues(event, link, effectiveExpiresAt)
  const DB = requireD1Database(requireCloudflareEnv(event))
  const insert = DB.prepare(`
    INSERT INTO links (
      slug, id, url, domain, comment, created_at, updated_at, expiration, title,
      description, image, favicon, apple, google, cloaking, redirect_with_query,
      disable_og, proxy, password, unsafe, geo, normalized_url, effective_expires_at
    )
    SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
    WHERE NOT EXISTS (SELECT 1 FROM link_tombstones WHERE slug = ?)
    ON CONFLICT(slug) DO NOTHING
  `).bind(
    values.slug,
    values.id,
    values.url,
    values.domain,
    values.comment,
    values.createdAt,
    values.updatedAt,
    values.expiration,
    values.title,
    values.description,
    values.image,
    values.favicon,
    values.apple,
    values.google,
    values.cloaking === null ? null : Number(values.cloaking),
    values.redirectWithQuery === null ? null : Number(values.redirectWithQuery),
    values.disableOg === null ? null : Number(values.disableOg),
    values.proxy === null ? null : Number(values.proxy),
    values.password,
    values.unsafe === null ? null : Number(values.unsafe),
    values.geo === null ? null : JSON.stringify(values.geo),
    values.normalizedUrl,
    values.effectiveExpiresAt,
    values.slug,
  )
  // Each tag statement relies on the preceding SQLite changes() result to keep the tombstone-guarded link and tags atomic.
  const tagStatements = link.tags.flatMap((tag) => [
    DB.prepare(`
      INSERT INTO tags (name)
      SELECT ? WHERE changes() = 1
      ON CONFLICT(name) DO UPDATE SET name = excluded.name
    `).bind(tag),
    DB.prepare(`
      INSERT INTO link_tags (link_slug, tag_name)
      SELECT ?, ? WHERE changes() = 1
      ON CONFLICT(link_slug, tag_name) DO UPDATE SET tag_name = excluded.tag_name
    `).bind(link.slug, tag),
  ])
  const [result] = await DB.batch([insert, ...tagStatements])
  return (result?.meta.changes ?? 0) > 0
}
