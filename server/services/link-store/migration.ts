import { and, desc, eq, isNull, sql } from 'drizzle-orm'
import { drizzle } from 'drizzle-orm/d1'
import type { H3Event } from 'nitro/h3'
import { createError } from 'nitro/h3'

import type { Link } from '#shared/schemas/link'
import { parseLegacyKvLink } from '#shared/schemas/link'
import type { LinkMigrationMarker, LinkMigrationRunResult } from '#shared/schemas/link-migration'
import { toErrorMessage } from '#shared/utils/error'

import { getRuntimeConfig } from '../../config/runtime'
import { linkMigrationRuns } from '../../database/schema'
import {
  getRequestD1Session,
  getRequestDrizzle,
  requireCloudflareEnv,
  requireD1Database,
  requireKvNamespace,
} from '../../utils/bindings'
import { getExpiration } from '../../utils/time'
import { buildD1LinkValues } from './d1/shared'

const MIGRATION_CURSOR_PREFIX = 'migration:v1:'

type MigrationRunRow = typeof linkMigrationRuns.$inferSelect

function encodeMigrationCursor(runId: string): string {
  return `${MIGRATION_CURSOR_PREFIX}${btoa(JSON.stringify({ runId }))}`
}

function decodeMigrationCursor(cursor: string): string {
  if (!cursor.startsWith(MIGRATION_CURSOR_PREFIX))
    throw createError({ status: 400, statusText: 'Invalid migration cursor' })
  try {
    const value = JSON.parse(atob(cursor.slice(MIGRATION_CURSOR_PREFIX.length))) as {
      runId?: unknown
    }
    if (typeof value.runId !== 'string' || !value.runId) throw new Error('Missing migration run ID')
    return value.runId
  } catch {
    throw createError({ status: 400, statusText: 'Invalid migration cursor' })
  }
}

function completedMigrationResult(): LinkMigrationRunResult {
  return {
    completed: true,
    list_complete: true,
    scanned: 0,
    inserted: 0,
    skipped: 0,
    expired: 0,
    failed: 0,
    failedItems: [],
  }
}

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
  const DB = getRequestD1Session(event)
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

export async function runLinkMigrationPage(
  event: H3Event,
  input: { cursor?: string; force: boolean },
): Promise<LinkMigrationRunResult> {
  const env = requireCloudflareEnv(event)
  // KV is the source this run copies from. Without the binding the listing below
  // would look complete after scanning nothing, marking the migration done and
  // leaving every legacy KV link unreachable.
  const KV = requireKvNamespace(env)
  const db = getRequestDrizzle(event)
  const { caseSensitive } = getRuntimeConfig(event)
  const now = Math.floor(Date.now() / 1000)
  let run: MigrationRunRow | null

  if (input.cursor) {
    const runId = decodeMigrationCursor(input.cursor)
    const [selectedRun] = await db
      .select()
      .from(linkMigrationRuns)
      .where(eq(linkMigrationRuns.id, runId))
      .limit(1)
    run = selectedRun ?? null
    if (!run) throw createError({ status: 409, statusText: 'Migration run no longer exists' })
    if (input.force !== run.force)
      throw createError({ status: 400, statusText: 'Migration cursor does not match force mode' })
  } else {
    const completedRun = await readCompletedLinkMigrationMarker(env)
    if (completedRun && !input.force) return completedMigrationResult()

    run = {
      id: crypto.randomUUID(),
      expectedCursor: null,
      scanned: 0,
      inserted: 0,
      skipped: 0,
      expired: 0,
      force: input.force,
      status: 'running',
      createdAt: now,
      updatedAt: now,
    }
    await db.insert(linkMigrationRuns).values(run)
  }

  if (run.status === 'completed') return completedMigrationResult()

  const page = await KV.list({
    prefix: 'link:',
    limit: 40,
    cursor: run.expectedCursor ?? undefined,
  })
  const result: LinkMigrationRunResult = {
    completed: false,
    list_complete: false,
    cursor: encodeMigrationCursor(run.id),
    scanned: page.keys.length,
    inserted: 0,
    skipped: 0,
    expired: 0,
    failed: 0,
    failedItems: [],
  }

  for (const key of page.keys) {
    try {
      const stored = await KV.getWithMetadata(key.name, { type: 'json' })
      const parsed = parseLegacyKvLink(stored.value, key.name.slice(5))
      if (!parsed.success)
        throw new Error(parsed.error.issues.map((issue) => issue.message).join('; '))

      const link = parsed.data
      link.slug = caseSensitive ? link.slug : link.slug.toLowerCase()
      const metadata = stored.metadata as Record<string, unknown> | null
      const metadataExpiration =
        typeof metadata?.expiration === 'number' ? metadata.expiration : undefined
      const effectiveExpiresAt =
        metadataExpiration ?? key.expiration ?? getExpiration(event, link.expiration)

      if (effectiveExpiresAt !== undefined && effectiveExpiresAt <= now) {
        result.expired++
        continue
      }

      if (await insertMigratedKvLink(event, link, effectiveExpiresAt)) result.inserted++
      else result.skipped++
    } catch (error) {
      result.failed++
      result.failedItems.push({
        key: key.name,
        reason: toErrorMessage(error),
      })
    }
  }

  if (result.failed > 0) {
    await db.delete(linkMigrationRuns).where(eq(linkMigrationRuns.id, run.id))
    delete result.cursor
    return result
  }

  const nextCursor: string | null =
    'cursor' in page && typeof page.cursor === 'string' ? page.cursor : null
  const status = page.list_complete ? 'completed' : 'running'
  const cursorCondition =
    run.expectedCursor === null
      ? isNull(linkMigrationRuns.expectedCursor)
      : eq(linkMigrationRuns.expectedCursor, run.expectedCursor)
  const [updatedRun] = await db
    .update(linkMigrationRuns)
    .set({
      expectedCursor: nextCursor,
      scanned: sql<number>`${linkMigrationRuns.scanned} + ${result.scanned}`,
      inserted: sql<number>`${linkMigrationRuns.inserted} + ${result.inserted}`,
      skipped: sql<number>`${linkMigrationRuns.skipped} + ${result.skipped}`,
      expired: sql<number>`${linkMigrationRuns.expired} + ${result.expired}`,
      status,
      updatedAt: now,
    })
    .where(
      and(
        eq(linkMigrationRuns.id, run.id),
        eq(linkMigrationRuns.status, 'running'),
        cursorCondition,
      ),
    )
    .returning()

  if (!updatedRun)
    throw createError({ status: 409, statusText: 'Migration page was already processed' })

  result.list_complete = page.list_complete
  if (page.list_complete) {
    result.completed = true
    delete result.cursor
  }
  return result
}
