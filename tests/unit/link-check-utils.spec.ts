import { getDashboardLinkDetailLocation, getDashboardLinkDetailUrl } from '../../src/lib/link-check'

describe('dashboard link detail navigation', () => {
  it('keeps analysis time and view while removing list slugs', () => {
    expect(
      getDashboardLinkDetailLocation('detail-slug', {
        from: '100',
        to: '200',
        slugs: ['beta', 'alpha'],
        view: 'heatmap',
        metric: 'visitors',
      }),
    ).toEqual({
      to: '/dashboard/link',
      search: {
        slug: 'detail-slug',
        from: '100',
        to: '200',
        view: 'heatmap',
        metric: 'visitors',
      },
    })
  })

  it('keeps an analysis preset and drops legacy filter slugs', () => {
    expect(
      getDashboardLinkDetailLocation('detail-slug', {
        range: 'today',
        filters: JSON.stringify({ slug: 'legacy-list-slug' }),
      }),
    ).toEqual({
      to: '/dashboard/link',
      search: { slug: 'detail-slug', range: 'today' },
    })
  })

  it('returns only the slug when there is no source query', () => {
    expect(getDashboardLinkDetailLocation('detail-slug')).toEqual({
      to: '/dashboard/link',
      search: { slug: 'detail-slug' },
    })
  })

  it('encodes the slug in a detail URL', () => {
    expect(getDashboardLinkDetailUrl('space / 中文?&=#')).toBe(
      '/dashboard/link?slug=space%20%2F%20%E4%B8%AD%E6%96%87%3F%26%3D%23',
    )
  })
})
