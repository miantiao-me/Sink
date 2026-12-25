import { describe, expect, it } from 'vite-plus/test'

import {
  buildDashboardHomeUrl,
  buildDashboardLinkUrl,
  buildShortUrl,
  isShortenableTabUrl,
  normalizeInstanceOrigin,
  toHostPermissionPattern,
} from '~/lib/url'

describe('extension url utilities', () => {
  it('normalizes valid HTTPS and loopback origins', () => {
    expect(normalizeInstanceOrigin('https://Sink.Cool/')).toBe('https://sink.cool')
    expect(normalizeInstanceOrigin('sink.cool')).toBe('https://sink.cool')
    expect(normalizeInstanceOrigin('http://localhost:7465/')).toBe('http://localhost:7465')
    expect(normalizeInstanceOrigin('127.0.0.1:7465')).toBe('http://127.0.0.1:7465')
  })

  it('rejects insecure remote origins, paths, credentials, and queries', () => {
    expect(normalizeInstanceOrigin('http://sink.cool')).toBeUndefined()
    expect(normalizeInstanceOrigin('https://sink.cool/dashboard')).toBeUndefined()
    expect(normalizeInstanceOrigin('https://user:pass@sink.cool')).toBeUndefined()
    expect(normalizeInstanceOrigin('https://sink.cool/?foo=1')).toBeUndefined()
    expect(normalizeInstanceOrigin('not a url')).toBeUndefined()
  })

  it('checks shortenable browser tab URLs', () => {
    expect(isShortenableTabUrl('https://example.com/a?b=1')).toBe(true)
    expect(isShortenableTabUrl('http://localhost:3000')).toBe(true)
    expect(isShortenableTabUrl('chrome://extensions')).toBe(false)
    expect(isShortenableTabUrl('about:blank')).toBe(false)
    expect(isShortenableTabUrl(undefined)).toBe(false)
  })

  it('builds short URLs, dashboard URLs, and host permission patterns', () => {
    expect(buildShortUrl('https://sink.cool/', 'docs')).toBe('https://sink.cool/docs')
    expect(buildShortUrl('https://sink.cool', '/docs', 'go.example.com')).toBe(
      'https://go.example.com/docs',
    )
    expect(buildShortUrl('http://localhost:7465', 'dev', 'go.local:7465')).toBe(
      'http://go.local:7465/dev',
    )
    expect(toHostPermissionPattern('https://sink.cool/')).toBe('https://sink.cool/*')
    expect(buildDashboardLinkUrl('https://sink.cool/', 'my-slug')).toBe(
      'https://sink.cool/dashboard/link?slug=my-slug',
    )
    expect(buildDashboardHomeUrl('https://sink.cool/')).toBe('https://sink.cool/dashboard/links')
  })
})
