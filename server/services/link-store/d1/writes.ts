import { and, eq, exists, isNotNull, lte, sql } from 'drizzle-orm'
import type { BatchItem } from 'drizzle-orm/batch'
import type { H3Event } from 'nitro/h3'

import type { Link } from '#shared/schemas/link'

import { links, linkTags, linkTombstones, tags } from '../../../database/schema'
import { getRequestDrizzle } from '../../../utils/bindings'
import { getOwnerScope, ownerEmailForNewLink } from '../../../utils/ownership'
import { ownerCondition } from './filters'
import { buildD1LinkValues, type LinkDatabase } from './rows'

export type ExpectedLinkVersion = Pick<Link, 'id' | 'updatedAt'>

function buildCreateLinkStatements(
  event: H3Event,
  db: LinkDatabase,
  link: Link,
): {
  statements: [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]]
  effectiveExpiresAt: number | null
} {
  const now = Math.floor(Date.now() / 1000)
  const scope = getOwnerScope(event)
  const values = buildD1LinkValues(event, link)
  const effectiveExpiresAt = values.effectiveExpiresAt
  const pendingValues = {
    ...values,
    effectiveExpiresAt: 0,
    ownerEmail: ownerEmailForNewLink(event),
  }
  const pendingLink = and(eq(links.slug, link.slug), eq(links.effectiveExpiresAt, 0))
  const insert = db
    .insert(links)
    .values(pendingValues)
    .onConflictDoUpdate({
      target: links.slug,
      set: pendingValues,
      setWhere: and(
        isNotNull(links.effectiveExpiresAt),
        lte(links.effectiveExpiresAt, now),
        ownerCondition(scope),
      ),
    })
    .returning({ slug: links.slug })
  const clearTombstone = db
    .delete(linkTombstones)
    .where(
      and(
        eq(linkTombstones.slug, link.slug),
        exists(db.select({ slug: links.slug }).from(links).where(pendingLink)),
      ),
    )
  const tagInserts = link.tags.map((tag) =>
    db
      .insert(tags)
      .select(
        db
          .select({ name: sql<string>`${tag}`.as('name') })
          .from(links)
          .where(pendingLink),
      )
      .onConflictDoNothing(),
  )
  const clearTags = db
    .delete(linkTags)
    .where(
      and(
        eq(linkTags.linkSlug, link.slug),
        exists(db.select({ slug: links.slug }).from(links).where(pendingLink)),
      ),
    )
  const associationInserts = link.tags.map((tag) =>
    db
      .insert(linkTags)
      .select(
        db
          .select({ linkSlug: links.slug, tagName: sql<string>`${tag}`.as('tag_name') })
          .from(links)
          .where(pendingLink),
      )
      .onConflictDoNothing(),
  )
  const finalize = db.update(links).set({ effectiveExpiresAt }).where(pendingLink)
  return {
    statements: [insert, clearTombstone, clearTags, ...tagInserts, ...associationInserts, finalize],
    effectiveExpiresAt,
  }
}

export async function d1CreateLink(
  event: H3Event,
  link: Link,
): Promise<{ created: boolean; effectiveExpiresAt: number | null }> {
  const db = getRequestDrizzle(event)
  const { statements, effectiveExpiresAt } = buildCreateLinkStatements(event, db, link)
  const [created] = await db.batch(statements)
  return { created: (created as { slug: string }[]).length > 0, effectiveExpiresAt }
}

export async function d1CreateLinks(
  event: H3Event,
  importedLinks: Link[],
): Promise<{ created: boolean; effectiveExpiresAt: number | null }[]> {
  if (!importedLinks.length) return []

  const db = getRequestDrizzle(event)
  const batches = importedLinks.map((link) => buildCreateLinkStatements(event, db, link))
  const insertIndexes: number[] = []
  let statementCount = 0
  const statements = batches.flatMap((batch) => {
    insertIndexes.push(statementCount)
    statementCount += batch.statements.length
    return batch.statements
  })
  const results = await db.batch(statements as [BatchItem<'sqlite'>, ...BatchItem<'sqlite'>[]])
  return batches.map((batch, index) => ({
    created: (results[insertIndexes[index]!] as { slug: string }[]).length > 0,
    effectiveExpiresAt: batch.effectiveExpiresAt,
  }))
}

export async function d1UpdateLink(
  event: H3Event,
  link: Link,
  expected?: ExpectedLinkVersion,
): Promise<{ updated: boolean; effectiveExpiresAt: number | null }> {
  const values = buildD1LinkValues(event, link)
  const db = getRequestDrizzle(event)
  const currentVersion = and(
    eq(links.slug, link.slug),
    ownerCondition(getOwnerScope(event)),
    expected ? eq(links.id, expected.id) : undefined,
    expected ? eq(links.updatedAt, expected.updatedAt) : undefined,
  )
  const update = db.update(links).set(values).where(currentVersion).returning({ slug: links.slug })
  const clearTags = db
    .delete(linkTags)
    .where(
      and(
        eq(linkTags.linkSlug, link.slug),
        exists(db.select({ slug: links.slug }).from(links).where(currentVersion)),
      ),
    )
  const tagInserts = link.tags.map((tag) =>
    db.insert(tags).values({ name: tag }).onConflictDoNothing(),
  )
  const associationInserts = link.tags.map((tag) =>
    db
      .insert(linkTags)
      .select(
        db
          .select({ linkSlug: links.slug, tagName: sql<string>`${tag}`.as('tag_name') })
          .from(links)
          .where(currentVersion),
      )
      .onConflictDoNothing(),
  )
  const results = await db.batch([clearTags, ...tagInserts, ...associationInserts, update])
  const updated = results.at(-1) as { slug: string }[]
  return { updated: updated.length > 0, effectiveExpiresAt: values.effectiveExpiresAt }
}

export async function d1SetLinkOwner(
  event: H3Event,
  slug: string,
  ownerEmail: string | null,
): Promise<boolean> {
  const db = getRequestDrizzle(event)
  const updated = await db
    .update(links)
    .set({ ownerEmail })
    .where(eq(links.slug, slug))
    .returning({ slug: links.slug })
  return updated.length > 0
}

export async function d1DeleteLink(event: H3Event, slug: string): Promise<boolean> {
  const db = getRequestDrizzle(event)
  const deletedAt = Math.floor(Date.now() / 1000)
  const target = and(eq(links.slug, slug), ownerCondition(getOwnerScope(event)))
  const [, deleted] = await db.batch([
    db
      .insert(linkTombstones)
      .select(
        db
          .select({ slug: links.slug, deletedAt: sql<number>`${deletedAt}`.as('deleted_at') })
          .from(links)
          .where(target),
      )
      .onConflictDoUpdate({ target: linkTombstones.slug, set: { deletedAt } }),
    db.delete(links).where(target).returning({ slug: links.slug }),
  ])
  return deleted.length > 0
}
