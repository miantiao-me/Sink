import { expect, it } from 'vite-plus/test'

import type { Link } from '#shared/schemas/link'
import { MAX_SLUG_LENGTH } from '#shared/utils/link-search'
import {
  editPayload,
  hasFutureExpiration,
  linkFields,
  type LinkFormValues,
  validateSlug,
  validateTags,
  validateUrl,
} from '~/lib/link-form'

const value: LinkFormValues = {
  url: ' https://example.com ',
  slug: 'docs',
  tags: ' News, ,NEWS, Docs ',
  domain: '',
  comment: ' ',
  password: '',
  expiration: 'keep',
}

it('preserves hidden edit settings but never resubmits the stored password or metadata', () => {
  const link: Link = {
    id: 'abcd1234',
    createdAt: 1,
    updatedAt: 2,
    slug: 'docs',
    tags: [],
    url: 'https://old.example',
    password: 'masked',
    expiration: 5000,
    domain: 'go.example',
    comment: 'remove me',
    redirectWithQuery: false,
    geo: { US: 'https://us.example' },
    title: 'Docs',
  }
  expect(JSON.parse(JSON.stringify(editPayload(link, value)))).toEqual({
    slug: 'docs',
    url: 'https://example.com',
    tags: ['news', 'docs'],
    expiration: 5000,
    redirectWithQuery: false,
    geo: link.geo,
    title: 'Docs',
  })
  expect(
    editPayload(link, { ...value, expiration: 'never', password: ' changed ', tags: '' }),
  ).toMatchObject({
    expiration: undefined,
    password: 'changed',
    tags: [],
  })
})

it('uses the same normalized limits for validation and submission', () => {
  const t = (key: string) => key
  expect(validateTags(value.tags, t)).toBeUndefined()
  expect(linkFields(value).tags).toEqual(['news', 'docs'])
  expect(validateTags('x'.repeat(33), t)).toBe('popup.validation.tag_too_long')
  expect(validateTags(Array.from({ length: 11 }, (_, i) => String(i)).join(','), t)).toBe(
    'popup.validation.tags_too_many',
  )
  expect(validateUrl(value.url, t, 10)).toBe('popup.validation.url_too_long')
  expect(validateUrl('file:///tmp', t)).toBe('popup.validation.url_required')
})

it('validates custom slugs and detects future expirations accurately', () => {
  const t = (key: string) => key
  expect(validateSlug('', t)).toBeUndefined()
  expect(validateSlug('docs-v2', t)).toBeUndefined()
  expect(validateSlug('a'.repeat(MAX_SLUG_LENGTH + 1), t)).toBe('popup.validation.slug_too_long')
  expect(validateSlug('bad slug!', t)).toBe('popup.validation.slug_invalid')
  expect(validateSlug('Dashboard', t)).toBe('popup.validation.slug_reserved')

  expect(hasFutureExpiration(undefined, 1000)).toBe(false)
  expect(hasFutureExpiration(999, 1000)).toBe(false)
  expect(hasFutureExpiration(1000, 1000)).toBe(false)
  expect(hasFutureExpiration(1001, 1000)).toBe(true)
})
