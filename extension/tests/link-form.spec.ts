import { expect, it } from 'vite-plus/test'

import type { Link } from '#shared/schemas/link'
import {
  editPayload,
  linkFields,
  type LinkFormValues,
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
