import { and, eq, exists, getTableColumns, or } from 'drizzle-orm'
import type { H3Event } from 'nitro/h3'

import type { Link } from '#shared/schemas/link'

import { linkMigrationRuns, links } from '../../../database/schema'
import { getRequestDrizzle } from '../../../utils/bindings'
import { canAccessLink, getOwnerScope } from '../../../utils/ownership'
import { activeCondition } from './filters'
import { linkTagsColumn, normalizeUrlWithoutQuery, rowsToLinks, rowToLink } from './rows'

/** Not owner-gated: backs public redirect resolution and create/upsert conflict detection. */
export async function d1GetActiveLink(
  event: H3Event,
  slug: string,
  { requireCompletedMigration = false } = {},
): Promise<{ link: Link; effectiveExpiresAt: number | null; ownerEmail: string | null } | null> {
  const db = getRequestDrizzle(event)
  const migrationCompleted = requireCompletedMigration
    ? exists(
        db
          .select({ id: linkMigrationRuns.id })
          .from(linkMigrationRuns)
          .where(eq(linkMigrationRuns.status, 'completed')),
      )
    : undefined
  const [row] = await db
    .select({ ...getTableColumns(links), tags: linkTagsColumn })
    .from(links)
    .where(and(eq(links.slug, slug), activeCondition(), migrationCompleted))
    .limit(1)
  if (!row) return null
  return {
    link: rowToLink(row),
    effectiveExpiresAt: row.effectiveExpiresAt,
    ownerEmail: row.ownerEmail,
  }
}

/** Owner-gated: returns null (as if not found) for a link the caller cannot access, unless admin. */
export async function d1GetAnyLink(event: H3Event, slug: string): Promise<Link | null> {
  const db = getRequestDrizzle(event)
  const rows = await db.select().from(links).where(eq(links.slug, slug)).limit(1)
  const row = rows[0]
  if (!row || !canAccessLink(event, row)) return null
  return (await rowsToLinks(db, [row]))[0] ?? null
}

export async function d1GetLinkOwner(
  event: H3Event,
  slug: string,
): Promise<{ exists: boolean; ownerEmail: string | null }> {
  const rows = await getRequestDrizzle(event)
    .select({ ownerEmail: links.ownerEmail })
    .from(links)
    .where(eq(links.slug, slug))
    .limit(1)
  const row = rows[0]
  return row ? { exists: true, ownerEmail: row.ownerEmail } : { exists: false, ownerEmail: null }
}

/** Owner-gated: returns a null link (as if not found) for a link the caller cannot access, unless admin. */
export async function d1GetLinkWithMetadata(
  event: H3Event,
  slug: string,
): Promise<{ link: Link | null; metadata: Record<string, unknown> | null }> {
  const db = getRequestDrizzle(event)
  const rows = await db.select().from(links).where(eq(links.slug, slug)).limit(1)
  const row = rows[0]
  const link = row && canAccessLink(event, row) ? ((await rowsToLinks(db, [row]))[0] ?? null) : null
  const isAdminCaller = getOwnerScope(event).admin
  return {
    link,
    metadata:
      row && link
        ? {
            expiration: row.effectiveExpiresAt ?? undefined,
            url: normalizeUrlWithoutQuery(link.url),
            comment: link.comment,
            ...(isAdminCaller ? { ownerEmail: row.ownerEmail } : {}),
          }
        : null,
  }
}

export async function d1HasActiveLinkVersion(event: H3Event, link: Link): Promise<boolean> {
  const rows = await getRequestDrizzle(event)
    .select({ id: links.id })
    .from(links)
    .where(
      and(
        eq(links.slug, link.slug),
        eq(links.id, link.id),
        eq(links.updatedAt, link.updatedAt),
        activeCondition(),
      ),
    )
    .limit(1)
  return rows.length > 0
}

export async function d1GetActiveLinkVersions(
  event: H3Event,
  expectedLinks: Link[],
): Promise<Set<string>> {
  if (!expectedLinks.length) return new Set()

  const rows = await getRequestDrizzle(event)
    .select({ slug: links.slug })
    .from(links)
    .where(
      and(
        activeCondition(),
        or(
          ...expectedLinks.map((link) =>
            and(
              eq(links.slug, link.slug),
              eq(links.id, link.id),
              eq(links.updatedAt, link.updatedAt),
            ),
          ),
        ),
      ),
    )
  return new Set(rows.map((row) => row.slug))
}
