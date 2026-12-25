import { cleanTrackingParams } from '../../shared/utils/url-clean'

describe('cleanTrackingParams', () => {
  it('strips common UTM and ad-click tracking parameters while preserving functional params', () => {
    const result = cleanTrackingParams(
      'https://example.com/article?id=42&utm_source=twitter&utm_medium=social&fbclid=abc123&ref_src=twsrc#section',
    )
    expect(result.removedCount).toBe(4)
    expect(result.cleanedUrl).toBe('https://example.com/article?id=42#section')
  })

  it('returns the original URL untouched when no tracking params exist', () => {
    const raw = 'https://example.com/search?q=sink&page=2'
    expect(cleanTrackingParams(raw)).toEqual({ cleanedUrl: raw, removedCount: 0 })
  })

  it('handles invalid URLs safely without throwing', () => {
    expect(cleanTrackingParams('not a url')).toEqual({ cleanedUrl: 'not a url', removedCount: 0 })
  })
})
