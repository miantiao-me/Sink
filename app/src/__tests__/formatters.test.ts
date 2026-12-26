import { describe, expect, it } from 'vitest'

import {
  buildChartPoints,
  buildConnectQRPayload,
  buildShortURL,
  countryFlag,
  displayShortURL,
  extractFirstURL,
  filterLinksByQuery,
  formatCompactNumber,
  formatDestinationPreview,
  formatDimensionName,
  formatExpirationStatus,
  formatRelativeTime,
  formatVisitCount,
  formatVisitShare,
  generateRandomSlug,
  isOwnInstanceUrl,
  isValidDestinationURL,
  normalizeServerURL,
  normalizeTags,
  parseClipboardURL,
  parseConnectQRPayload,
  parseStatsTime,
  resolveAssetURL,
  validateNewTag,
} from '@/lib/formatters'
import { APP_LOCALES, resolveAppLocale, setActiveAppLocaleOverride, t } from '@/lib/i18n'
import { applyUtmParam, extractUtmParams, stripTrackingParams } from '@/lib/links/url-params'

describe('URL & slug formatters', () => {
  it('offers only standalone HTTP(S) clipboard entries without rewriting them', () => {
    const url = 'https://example.org/search?q=a%20b#here!'
    expect(parseClipboardURL('  ' + url + '\n')).toBe(url)
    expect(parseClipboardURL('http://[::1]:8080/')).toBe('http://[::1]:8080/')
    for (const text of [
      '',
      'hello',
      'example.org',
      'mailto:me@example.org',
      'file:///tmp/a',
      'https:foo',
      'https://',
      'https:///host',
      'See ' + url,
      url + ' notes',
      url + '\n' + url,
    ])
      expect(parseClipboardURL(text)).toBeNull()
  })

  it('normalizes server URLs across bare hosts, paths, and localhost', () => {
    expect(normalizeServerURL('sink.cool')).toBe('https://sink.cool')
    expect(normalizeServerURL('  https://sink.cool/  ')).toBe('https://sink.cool')
    expect(normalizeServerURL('https://example.com/sink/?a=1#top')).toBe('https://example.com/sink')
    expect(normalizeServerURL('http://localhost:5483/')).toBe('http://localhost:5483')
    expect(normalizeServerURL('localhost:5483')).toBe('http://localhost:5483')
    expect(normalizeServerURL('192.168.1.10:5483')).toBe('http://192.168.1.10:5483')
    expect(normalizeServerURL('')).toBeNull()
    expect(normalizeServerURL('ftp://sink.cool')).toBeNull()
  })

  it('validates http/https destinations and extracts shared URLs from text', () => {
    expect(isValidDestinationURL('https://sink.cool/docs')).toBe(true)
    expect(isValidDestinationURL('http://localhost:3000')).toBe(true)
    expect(isValidDestinationURL('sink.cool')).toBe(false)
    expect(isValidDestinationURL('javascript:alert(1)')).toBe(false)

    expect(extractFirstURL('Check this out: https://bklit.com/docs/react-native.')).toBe(
      'https://bklit.com/docs/react-native',
    )
    expect(extractFirstURL('See (https://en.wikipedia.org/wiki/URL_(disambiguation)).')).toBe(
      'https://en.wikipedia.org/wiki/URL_(disambiguation)',
    )
    expect(extractFirstURL('Plain note with no links')).toBeNull()

    const ownHosts = ['https://sink.cool', 'sink.cool', 'go.example.com']
    expect(isOwnInstanceUrl('https://sink.cool', ownHosts)).toBe(true)
    expect(isOwnInstanceUrl('https://SINK.COOL/abc?x=1', ownHosts)).toBe(true)
    expect(isOwnInstanceUrl('https://go.example.com/promo', ownHosts)).toBe(true)
    expect(isOwnInstanceUrl('https://github.com/miantiao-me/Sink', ownHosts)).toBe(false)
  })

  it('builds schemeless short URLs, respects custom domains, and resolves assets', () => {
    expect(buildShortURL('https://sink.cool/', 'abc')).toBe('https://sink.cool/abc')
    expect(buildShortURL('https://sink.cool/', 'abc', 'go.example.com')).toBe(
      'https://go.example.com/abc',
    )
    expect(displayShortURL('https://sink.cool/abc')).toBe('sink.cool/abc')
    expect(formatDestinationPreview('https://www.github.com/miantiao-me/Sink/')).toBe(
      'github.com/miantiao-me/Sink',
    )
    expect(resolveAssetURL('https://sink.cool', '/_assets/og.png')).toBe(
      'https://sink.cool/_assets/og.png',
    )
    expect(resolveAssetURL('https://sink.cool', 'https://cdn.example.com/a.png')).toBe(
      'https://cdn.example.com/a.png',
    )
    expect(resolveAssetURL('https://sink.cool', 'h')).toBeNull()
    expect(resolveAssetURL('https://sink.cool', '//evil.com/x.png')).toBeNull()
    expect(generateRandomSlug(6)).toMatch(/^[23456789abcdefghjkmnpqrstuvwxyz]{6}$/)
  })

  it('round-trips and parses instance connection payloads from deep links, JSON, and two-line text', () => {
    const encoded = buildConnectQRPayload('https://sink.cool', 'tok+123/abc=?')
    expect(encoded.startsWith('sink://connect?')).toBe(true)
    expect(parseConnectQRPayload(encoded)).toEqual({
      serverURL: 'https://sink.cool',
      token: 'tok+123/abc=?',
    })

    expect(
      parseConnectQRPayload('sink://connect?url=https%3A%2F%2Fsink.cool&token=secret1234'),
    ).toEqual({ serverURL: 'https://sink.cool', token: 'secret1234' })

    expect(
      parseConnectQRPayload(JSON.stringify({ server: 'sink.cool', siteToken: 'tok_99999999' })),
    ).toEqual({ serverURL: 'https://sink.cool', token: 'tok_99999999' })

    expect(parseConnectQRPayload('https://sink.cool\nmy_token_1234')).toEqual({
      serverURL: 'https://sink.cool',
      token: 'my_token_1234',
    })

    expect(
      parseConnectQRPayload('https://example.com/cb?url=https://sink.cool&token=abc'),
    ).toBeNull()
    expect(parseConnectQRPayload('just some random text')).toBeNull()
  })
})

describe('Tags, numbers & relative timestamps', () => {
  it('normalizes and validates tags according to Sink limits', () => {
    expect(normalizeTags([' Blog ', 'blog', 'Release', ''])).toEqual(['blog', 'release'])
    expect(validateNewTag('  Docs ', ['blog'])).toEqual({
      ok: true,
      tag: 'docs',
    })
    expect(validateNewTag('blog', ['blog'])).toEqual({ ok: true, tag: null })
    expect(validateNewTag('a'.repeat(33), [])).toEqual({
      ok: false,
      error: 'Keep each tag under 32 characters.',
    })
    expect(validateNewTag('extra', ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10'])).toEqual({
      ok: false,
      error: 'Add up to 10 tags.',
    })
  })

  it('formats compact counts, relative times, and expiration states', () => {
    expect(formatCompactNumber(0)).toBe('0')
    expect(formatCompactNumber(999)).toBe('999')
    expect(formatCompactNumber(1234)).toBe('1.2K')
    expect(formatCompactNumber(2500)).toBe('2.5K')
    expect(formatCompactNumber(8000)).toBe('8K')
    expect(formatCompactNumber(1_250_000)).toBe('1.3M')
    expect(formatVisitCount(1)).toBe('1 visit')
    expect(formatVisitCount(1200)).toBe('1.2K visits')

    const nowMs = 1_760_000_000_000
    const nowSec = Math.floor(nowMs / 1000)
    expect(formatRelativeTime(nowSec - 4, nowMs)).toBe('just now')
    expect(formatRelativeTime(nowSec - 45, nowMs)).toBe('45s ago')
    expect(formatRelativeTime(nowSec - 600, nowMs)).toBe('10m ago')
    expect(formatRelativeTime(nowSec - 7200, nowMs)).toBe('2h ago')
    expect(formatRelativeTime(nowSec - 3 * 86_400, nowMs)).toBe('3d ago')

    expect(formatExpirationStatus(nowSec - 10, nowMs)).toEqual({
      expired: true,
      label: 'Expired',
    })
    expect(formatExpirationStatus(nowSec + 3 * 86_400, nowMs)).toEqual({
      expired: false,
      label: '3d left',
    })
  })
})

describe('Stats time & dimension formatting', () => {
  it('parses Sink local timestamps without UTC day drift', () => {
    const day = parseStatsTime('2026-10-18')
    expect(day?.getFullYear()).toBe(2026)
    expect(day?.getMonth()).toBe(9)
    expect(day?.getDate()).toBe(18)
    expect(day?.getHours()).toBe(0)

    const minute = parseStatsTime('2026-10-18 14:25')
    expect(minute?.getHours()).toBe(14)
    expect(minute?.getMinutes()).toBe(25)
    expect(parseStatsTime('not-a-date')).toBeNull()
  })

  it('synthesizes a flat zero baseline when views are empty', () => {
    const pts = buildChartPoints([], { start: 1700000000, end: 1700086400 }, 'day')
    expect(pts).toHaveLength(2)
    expect(pts[0].visits).toBe(0)
    expect(pts[1].visits).toBe(0)
  })

  it('keeps small traffic shares distinguishable from zero', () => {
    expect(formatVisitShare(0, 0)).toBe('0%')
    expect(formatVisitShare(1, 2000)).toBe('<0.1%')
    expect(formatVisitShare(1, 3)).toBe('33.3%')
  })

  it('renders ISO flags and human-readable dimension labels', () => {
    expect(countryFlag('US')).toBe('🇺🇸')
    expect(countryFlag('t1')).toBe('🌐')
    expect(formatDimensionName('', 'referer')).toBe('(None)')
    expect(formatDimensionName('none', 'referer')).toBe('Direct')
    expect(formatDimensionName('github.com', 'referer')).toBe('github.com')
    expect(formatDimensionName('docs', 'slug')).toBe('/docs')
    expect(formatDimensionName('mobile', 'deviceType')).toBe('Mobile')
    expect(formatDimensionName('', 'browser')).toBe('Unknown')
  })

  it('filters links across slug, destination URL, comment, title, domain, and tags', () => {
    const links = [
      {
        id: '1',
        slug: 'bklit',
        url: 'https://bklit.com',
        domain: 'go.bklit.com',
        tags: ['charts'],
      },
      { id: '2', slug: 'sink', url: 'https://sink.cool', comment: 'Hero CTA' },
    ]
    expect(filterLinksByQuery(links, '   ')).toHaveLength(2)
    expect(filterLinksByQuery(links, 'CHARTS').map((l) => l.id)).toEqual(['1'])
    expect(filterLinksByQuery(links, 'go.bklit').map((l) => l.id)).toEqual(['1'])
    expect(filterLinksByQuery(links, 'hero').map((l) => l.id)).toEqual(['2'])
    expect(filterLinksByQuery(links, 'missing')).toHaveLength(0)
  })

  it('edits UTM parameters and strips trackers without dropping the fragment', () => {
    const withUtm = applyUtmParam('https://sink.cool/docs?ref=home', 'utm_source', 'twitter')
    expect(withUtm).toBe('https://sink.cool/docs?ref=home&utm_source=twitter')
    expect(extractUtmParams(withUtm).utm_source).toBe('twitter')

    const cleaned = stripTrackingParams(
      'https://sink.cool/docs?id=7&utm_source=twitter&fbclid=xyz#top',
    )
    expect(cleaned).toEqual({
      cleanedUrl: 'https://sink.cool/docs?id=7#top',
      removedCount: 2,
    })
  })

  it('resolves all 13 regional app locales and supports runtime overrides', () => {
    expect(APP_LOCALES).toHaveLength(13)
    expect(resolveAppLocale('ar')).toBe('ar-SA')
    expect(resolveAppLocale('zh-Hans-CN')).toBe('zh-CN')
    expect(resolveAppLocale('zh-CN')).toBe('zh-CN')
    expect(resolveAppLocale('zh-Hant-TW')).toBe('zh-TW')
    expect(resolveAppLocale('zh-HK')).toBe('zh-TW')
    expect(resolveAppLocale('ja')).toBe('ja-JP')
    expect(resolveAppLocale('ja-JP')).toBe('ja-JP')
    expect(resolveAppLocale('ko')).toBe('ko-KR')
    expect(resolveAppLocale('de')).toBe('de-DE')
    expect(resolveAppLocale('fr')).toBe('fr-FR')
    expect(resolveAppLocale('id')).toBe('id-ID')
    expect(resolveAppLocale('it')).toBe('it-IT')
    expect(resolveAppLocale('pt')).toBe('pt-BR')
    expect(resolveAppLocale('pt-BR')).toBe('pt-BR')
    expect(resolveAppLocale('pt-PT')).toBe('pt-PT')
    expect(resolveAppLocale('vi')).toBe('vi-VN')
    expect(resolveAppLocale('en-GB')).toBe('en-US')
    expect(t('tabs.links', undefined, 'zh-CN')).toBe('短链')
    expect(t('tabs.links', undefined, 'zh-TW')).toBe('短網址')
    expect(t('tabs.links', undefined, 'ja-JP')).toBe('リンク')

    setActiveAppLocaleOverride('ja-JP')
    try {
      expect(formatVisitCount(1)).toBe('1 回アクセス')
      expect(formatDimensionName('', 'referer')).toBe('（なし）')
    } finally {
      setActiveAppLocaleOverride(null)
    }
    expect(formatVisitCount(1)).toBe('1 visit')
  })
})
