import { customAlphabet } from 'nanoid'
import { z } from 'zod'

import {
  APP_CONFIG,
  resolveConfiguredMaxUrlLength,
  resolveConfiguredSlugLength,
} from '../config/app'
import { isHttpUrl, normalizeDomain } from '../utils/domain'
import { LINK_PASSWORD_MASK_PREFIX } from '../utils/link-password'
import {
  isWithinLinkSearchKeywordLimit,
  LINK_SEARCH_KEYWORD_MAX_BYTES,
  MAX_SLUG_LENGTH,
} from '../utils/link-search'

const { slugRegex, reserveSlug } = APP_CONFIG
const reservedSlugs = new Set(reserveSlug.map((slug) => slug.toLowerCase()))

// Module-level limits read `process.env` once at load time (populated via `nodejs_compat`
// in Workers) because OpenAPI generation and frontend forms rely on static schemas.
const slugDefaultLength = resolveConfiguredSlugLength()
export const MAX_URL_LENGTH = resolveConfiguredMaxUrlLength()

export const nanoid = (length: number = slugDefaultLength) =>
  customAlphabet('23456789abcdefghjkmnpqrstuvwxyz', length)

const MAX_GEO_ROUTES = 26 * 26

const GeoSchema = z.preprocess(
  (value, ctx) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return value

    const record = value as Record<string, unknown>
    // Stop past the two-letter code ceiling in a single pass so oversized objects
    // fail before allocating full entry arrays or validating every key in `z.record`.
    const normalized: Record<string, unknown> = {}
    let count = 0
    for (const key in record) {
      if (!Object.hasOwn(record, key)) continue
      if (++count > MAX_GEO_ROUTES) {
        ctx.addIssue({
          code: 'custom',
          message: `Geo routing rules must not exceed ${MAX_GEO_ROUTES} entries`,
        })
        return z.NEVER
      }
      normalized[key.trim().toUpperCase()] = record[key]
    }

    return normalized
  },
  z.record(
    z
      .string()
      .trim()
      .regex(/^[A-Z]{2}$/),
    z.string().trim().url().max(MAX_URL_LENGTH),
  ),
)

const TagsSchema = z
  .preprocess(
    (value) => {
      if (!Array.isArray(value)) return value
      return [
        ...new Set(value.map((tag) => (typeof tag === 'string' ? tag.trim().toLowerCase() : tag))),
      ]
    },
    z.array(z.string().min(1).max(32)).max(10),
  )
  .default([])

export const LinkPasswordSchema = z
  .string()
  .trim()
  .min(1)
  .max(128)
  .refine(
    (password) => !password.startsWith(LINK_PASSWORD_MASK_PREFIX),
    'masked password cannot be submitted',
  )
  .describe('Password protection for the link.')

export const EditLinkPasswordSchema = z
  .string()
  .trim()
  .max(128)
  .refine(
    (password) => !password.startsWith(LINK_PASSWORD_MASK_PREFIX),
    'masked password cannot be submitted',
  )
  .optional()
  .describe(
    'Password protection for the link. An empty string clears it; omitting keeps the stored one.',
  )

const IdSchema = z.string().trim().min(1).max(26)
export const UrlSchema = z
  .string()
  .trim()
  .min(1, 'URL is required')
  .max(MAX_URL_LENGTH, `URL must not exceed ${MAX_URL_LENGTH} characters`)
  .url('URL format is invalid')
export const SlugSchema = z.string().trim().max(MAX_SLUG_LENGTH).regex(slugRegex)
// `server/middleware/1.redirect.ts` skips reserved slugs before it looks a link up, so a
// link written to one never redirects. Reject them where new links come in, and compare
// case-insensitively because write paths lowercase the slug unless `caseSensitive` is set.
// Never apply this to stored or legacy KV records: links written before this check must
// stay readable, exportable, and deletable.
const NewSlugSchema = SlugSchema.refine(
  (slug) => !reservedSlugs.has(slug.toLowerCase()),
  'slug is reserved',
)
const FaviconSchema = z
  .string()
  .trim()
  .max(128)
  .refine(
    (value) => (value.startsWith('/') ? !value.startsWith('//') : isHttpUrl(value)),
    'favicon must be an http(s) URL or a relative path',
  )
const DomainSchema = z
  .string()
  .trim()
  .max(255)
  .refine((value) => Boolean(normalizeDomain(value)), 'Domain format is invalid')

const TimestampSchema = z.number().int().safe()
const ExpirationSchema = TimestampSchema.refine(
  (expiration) => expiration > Math.floor(Date.now() / 1000),
  {
    message: 'expiration must be greater than current time',
    path: ['expiration'],
  },
)

/** The writable link fields. Descriptions carry into the generated MCP tool schemas. */
export const LinkFieldsSchema = z.object({
  url: UrlSchema.describe('The target URL.'),
  slug: SlugSchema.describe('The slug identifying the short link.'),
  domain: DomainSchema.optional().describe(
    'Restrict the short link to a specific domain (host). Leave unset to serve on all domains.',
  ),
  comment: z.string().trim().max(2048).optional().describe('Optional internal note.'),
  expiration: ExpirationSchema.optional().describe('Unix seconds. Must be in the future.'),
  title: z.string().trim().max(256).optional().describe('Overrides the title in the link preview.'),
  description: z
    .string()
    .trim()
    .max(2048)
    .optional()
    .describe('Overrides the description in the link preview.'),
  image: z.string().trim().max(128).optional().describe('Overrides the image in the link preview.'),
  favicon: FaviconSchema.optional().describe(
    'Browser tab icon on pages rendered for the link, such as cloaking.',
  ),
  apple: z
    .string()
    .trim()
    .url()
    .max(MAX_URL_LENGTH)
    .optional()
    .describe('Apple App Store redirect URL.'),
  google: z
    .string()
    .trim()
    .url()
    .max(MAX_URL_LENGTH)
    .optional()
    .describe('Google Play Store redirect URL.'),
  cloaking: z.boolean().optional().describe('Mask the destination URL behind the short link.'),
  redirectWithQuery: z
    .boolean()
    .optional()
    .describe(
      'Append incoming query parameters to the destination URL. Omit to follow the global setting.',
    ),
  disableOg: z
    .boolean()
    .optional()
    .describe(
      'Disable social media OpenGraph preview cards for this link. Omit to follow the global setting.',
    ),
  proxy: z.boolean().optional().describe('Reverse-proxy the destination instead of redirecting.'),
  password: LinkPasswordSchema.optional(),
  unsafe: z.boolean().optional().describe('Show a warning page before redirecting.'),
  geo: GeoSchema.optional().describe(
    'Geo-routing rules mapping a two-letter country code to a URL.',
  ),
  tags: TagsSchema.describe('Up to 10 normalized link tags, each 1-32 characters.'),
})

export const CreateLinkSchema = LinkFieldsSchema.extend({
  id: IdSchema.default(nanoid(10)),
  // `default()` only fires on `undefined`, so a blank slug would fail the slug pattern
  // instead of generating one. Normalized the way `ImportLinkSchema` handles an empty `id`.
  slug: z
    .preprocess(
      (value) => (typeof value === 'string' && !value.trim() ? undefined : value),
      // Generate after parsing so the request's instance configuration is available.
      NewSlugSchema.default(''),
    )
    .describe(
      'The slug identifying the short link. Omit it or send an empty string to generate one.',
    ),
  createdAt: TimestampSchema.default(() => Math.floor(Date.now() / 1000)),
  updatedAt: TimestampSchema.default(() => Math.floor(Date.now() / 1000)),
})

export const EditLinkSchema = LinkFieldsSchema.extend({
  password: EditLinkPasswordSchema,
})

export const ImportLinkSchema = LinkFieldsSchema.extend({
  slug: NewSlugSchema,
  id: z.preprocess(
    (value) => (typeof value === 'string' && !value.trim() ? undefined : value),
    IdSchema.optional(),
  ),
  createdAt: TimestampSchema.optional(),
  updatedAt: TimestampSchema.optional(),
  expiration: TimestampSchema.optional(),
})

export const StoredLinkSchema = LinkFieldsSchema.extend({
  id: IdSchema,
  createdAt: TimestampSchema,
  updatedAt: TimestampSchema,
  expiration: TimestampSchema.optional(),
})

const LinkKeywordSchema = z
  .string()
  .trim()
  .refine(isWithinLinkSearchKeywordLimit, {
    message: `Search query must not exceed ${LINK_SEARCH_KEYWORD_MAX_BYTES} UTF-8 bytes`,
  })
  .describe(
    `Case-insensitive substring matched against slug, URL, comment, or tag. Limited to ${LINK_SEARCH_KEYWORD_MAX_BYTES} UTF-8 bytes.`,
  )

const LinkSlugFilterSchema = z
  .string()
  .trim()
  .min(1)
  .max(MAX_SLUG_LENGTH)
  .describe('Short link slug matched exactly.')
const LinkTagFilterSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1)
  .max(32)
  .describe('Exact tag match, normalized to lowercase.')
const LinkOwnerFilterSchema = z
  .string()
  .trim()
  .min(1)
  .max(320)
  .describe(
    'Admin-only: exact owner email filter, or "__unassigned__" for links with no owner. Ignored for non-admins.',
  )
const LinkStatusFilterSchema = z.enum(['active', 'expired', 'all']).default('active')
const LinkQueryLimitSchema = z.coerce
  .number()
  .int()
  .min(1)
  .max(1000)
  .default(20)
  .describe('Maximum number of results, 1-1000.')

/** Read contracts shared by the REST link routes and the MCP link tools. */
export const LinkFilterQuerySchema = z.object({
  q: LinkKeywordSchema.optional(),
  slug: LinkSlugFilterSchema.optional(),
  url: z
    .string()
    .trim()
    .url()
    .max(MAX_URL_LENGTH)
    .optional()
    .describe('Target URL matched exactly.'),
  tag: LinkTagFilterSchema.optional(),
  domain: DomainSchema.optional().describe('Exact domain filter (host).'),
  owner: LinkOwnerFilterSchema.optional(),
  status: LinkStatusFilterSchema,
})

export const SearchLinksQuerySchema = LinkFilterQuerySchema.extend({
  limit: LinkQueryLimitSchema,
})

/** POST /api/link/search body: an exact URL match kept out of the query string. */
export const ExactUrlSearchSchema = SearchLinksQuerySchema.pick({ url: true, limit: true }).extend({
  url: UrlSchema.describe('Normalized target URL to match exactly.'),
})

export const ListLinksQuerySchema = LinkFilterQuerySchema.pick({
  tag: true,
  domain: true,
  owner: true,
  status: true,
}).extend({
  limit: LinkQueryLimitSchema,
  cursor: z
    .string()
    .trim()
    .max(1024)
    .optional()
    .describe('Pagination cursor returned by a previous call.'),
  sort: z.enum(['az', 'za', 'newest', 'oldest']).default('newest'),
})

export const LinkSlugQuerySchema = z.object({
  slug: z.string().trim().min(1).max(MAX_SLUG_LENGTH),
})

export const DeleteLinkSchema = z.object({
  slug: SlugSchema,
  deleteAssets: z
    .boolean()
    .optional()
    .default(false)
    .describe('Also delete uploaded R2 images under this slug.'),
})

export const SetLinkOwnerSchema = z.object({
  slug: SlugSchema,
  ownerEmail: z.preprocess((value) => {
    if (typeof value !== 'string') return value
    const trimmed = value.trim().toLowerCase()
    return trimmed || null
  }, z.email('Invalid owner email').nullable()),
})

export function parseLegacyKvLink(value: unknown, slug: string) {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return StoredLinkSchema.safeParse(value)

  const link = value as Record<string, unknown>
  const now = Math.floor(Date.now() / 1000)
  const isEmpty = (field: unknown) =>
    field === undefined || field === null || (typeof field === 'string' && !field.trim())
  return StoredLinkSchema.safeParse({
    ...link,
    id: isEmpty(link.id) ? nanoid(10)() : link.id,
    slug: isEmpty(link.slug) ? slug : link.slug,
    createdAt: isEmpty(link.createdAt) ? now : link.createdAt,
    updatedAt: isEmpty(link.updatedAt) ? now : link.updatedAt,
  })
}

export type Link = z.infer<typeof StoredLinkSchema>
export type EditLink = z.infer<typeof EditLinkSchema>

export interface ExportData {
  version: string
  exportedAt: string
  count: number
  links: Link[]
  cursor?: string
  list_complete: boolean
}
