import { sql } from 'drizzle-orm'
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core'

import type { Link } from '../../shared/schemas/link'

export const links = sqliteTable(
  'links',
  {
    slug: text().primaryKey(),
    id: text().notNull(),
    url: text().notNull(),
    domain: text(),
    comment: text(),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    expiration: integer(),
    title: text(),
    description: text(),
    image: text(),
    favicon: text(),
    apple: text(),
    google: text(),
    cloaking: integer({ mode: 'boolean' }),
    redirectWithQuery: integer('redirect_with_query', { mode: 'boolean' }),
    disableOg: integer('disable_og', { mode: 'boolean' }),
    proxy: integer({ mode: 'boolean' }),
    password: text(),
    unsafe: integer({ mode: 'boolean' }),
    geo: text({ mode: 'json' }).$type<Link['geo']>(),
    normalizedUrl: text('normalized_url').notNull(),
    effectiveExpiresAt: integer('effective_expires_at'),
    ownerEmail: text('owner_email'),
  },
  (table) => [
    index('links_created_at_slug_idx').on(table.createdAt, table.slug),
    index('links_created_at_desc_slug_idx').on(sql`${table.createdAt} desc`, table.slug),
    index('links_normalized_url_idx').on(table.normalizedUrl),
    index('links_id_idx').on(table.id),
    index('links_domain_idx').on(table.domain),
    index('links_owner_email_idx').on(table.ownerEmail),
  ],
)

export const tags = sqliteTable('tags', {
  name: text().primaryKey(),
})

export const linkTags = sqliteTable(
  'link_tags',
  {
    linkSlug: text('link_slug')
      .notNull()
      .references(() => links.slug, { onDelete: 'cascade' }),
    tagName: text('tag_name')
      .notNull()
      .references(() => tags.name, { onDelete: 'cascade' }),
  },
  (table) => [
    primaryKey({ columns: [table.linkSlug, table.tagName] }),
    index('link_tags_tag_name_link_slug_idx').on(table.tagName, table.linkSlug),
  ],
)

export const linkTombstones = sqliteTable('link_tombstones', {
  slug: text().primaryKey(),
  deletedAt: integer('deleted_at').notNull(),
})

export const linkMigrationRuns = sqliteTable(
  'link_migration_runs',
  {
    id: text().primaryKey(),
    expectedCursor: text('expected_cursor'),
    scanned: integer().notNull().default(0),
    inserted: integer().notNull().default(0),
    skipped: integer().notNull().default(0),
    expired: integer().notNull().default(0),
    force: integer({ mode: 'boolean' }).notNull(),
    status: text({ enum: ['running', 'completed'] })
      .notNull()
      .default('running'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (table) => [
    index('link_migration_runs_status_updated_at_desc_created_at_desc_id_desc_idx').on(
      table.status,
      sql`${table.updatedAt} desc`,
      sql`${table.createdAt} desc`,
      sql`${table.id} desc`,
    ),
  ],
)
