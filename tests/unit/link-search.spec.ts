import { describe, expect, it } from 'vitest'
import {
  createLinkSearchResolver,
  isWithinLinkSearchKeywordLimit,
  matchesLinkSearchSelector,
  stripUrlQuery,
} from '#shared/utils/link-search'

const resolve = createLinkSearchResolver({
  hosts: ['example.com', 'go.example.com', 'localhost:7465'],
  slugRegex: /^[a-z0-9]+(?:-[a-z0-9]+)*$/i,
  reserveSlug: ['dashboard'],
})

describe('link search utilities', () => {
  it('checks the 48-byte escaped LIKE keyword limit', () => {
    expect(isWithinLinkSearchKeywordLimit('a'.repeat(48))).toBe(true)
    expect(isWithinLinkSearchKeywordLimit('a'.repeat(49))).toBe(false)
    expect(isWithinLinkSearchKeywordLimit('%'.repeat(24))).toBe(true)
    expect(isWithinLinkSearchKeywordLimit('%'.repeat(25))).toBe(false)
    expect(isWithinLinkSearchKeywordLimit('界'.repeat(16))).toBe(true)
    expect(isWithinLinkSearchKeywordLimit('界'.repeat(17))).toBe(false)
  })

  it('strips query strings from valid URLs and ignores invalid input', () => {
    expect(stripUrlQuery('https://target.example/launch?utm_source=xhs')).toBe('https://target.example/launch')
    expect(stripUrlQuery('  https://target.example/launch?a=1#section  ')).toBe('https://target.example/launch#section')
    expect(stripUrlQuery('not-a-url')).toBeUndefined()
    expect(stripUrlQuery('   ')).toBeUndefined()
  })

  it('resolves full and protocol-less own short links to exact slug queries', () => {
    expect(resolve('https://example.com/spring-sale-newsletter-signup-form'))
      .toEqual({ slug: 'spring-sale-newsletter-signup-form' })
    expect(resolve('https://EXAMPLE.COM/foo/?utm_source=xhs#top'))
      .toEqual({ slug: 'foo' })
    expect(resolve('https://go.example.com/promo-2026'))
      .toEqual({ slug: 'promo-2026' })
    expect(resolve('http://localhost:7465/local-slug'))
      .toEqual({ slug: 'local-slug' })
    expect(resolve('go.example.com/no-scheme-slug?ref=1'))
      .toEqual({ slug: 'no-scheme-slug' })
  })

  it('keeps non-matching hosts, reserved paths, multi-segment paths, and credentials off own-slug matching', () => {
    expect(resolve('https://other.example/foo')).toEqual({ q: 'https://other.example/foo' })
    expect(resolve('https://example.com/')).toEqual({ q: 'https://example.com/' })
    expect(resolve('https://example.com/dashboard')).toEqual({ q: 'https://example.com/dashboard' })
    expect(resolve('https://example.com/a/b')).toEqual({ q: 'https://example.com/a/b' })
    expect(resolve('https://user:pass@example.com/foo')).toEqual({ q: 'https://user:pass@example.com/foo' })
    expect(resolve('ftp://example.com/foo')).toEqual({ q: 'ftp://example.com/foo' })
  })

  it('resolves long slugs, long external URLs, and normal keywords', () => {
    expect(resolve('   ')).toBeUndefined()
    expect(resolve('spring-sale-newsletter-signup-form'))
      .toEqual({ q: 'spring-sale-newsletter-signup-form' })

    const longSlug = 'spring-sale-newsletter-signup-form-with-extra-segments'
    expect(longSlug.length).toBeGreaterThan(48)
    expect(resolve(longSlug)).toEqual({ slug: longSlug })

    const longExternalUrl = 'https://docs.example.org/guides/very-long-destination-url?utm_source=sink'
    expect(resolve(longExternalUrl)).toEqual({ url: longExternalUrl })

    const oversizedPhrase = 'this is a long free-form search phrase exceeding forty eight bytes'
    expect(resolve(oversizedPhrase)).toEqual({ q: oversizedPhrase })
  })

  it('matches local search items consistently across slug, url, and keyword selectors', () => {
    const item = {
      slug: 'spring-sale',
      url: 'https://target.example/launch',
      comment: 'Newsletter promo',
      tags: ['campaign'],
    }

    expect(matchesLinkSearchSelector(item, { slug: 'Spring-Sale' })).toBe(true)
    expect(matchesLinkSearchSelector(item, { slug: 'spring' })).toBe(false)
    expect(matchesLinkSearchSelector(item, { url: 'https://target.example/launch?utm_source=x' })).toBe(true)
    expect(matchesLinkSearchSelector(item, { q: 'promo' })).toBe(true)
    expect(matchesLinkSearchSelector(item, undefined)).toBe(false)
  })
})
