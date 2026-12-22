import { useLinksStore } from '../../src/stores/useLinksStore'

describe('useLinksStore', () => {
  beforeEach(() => {
    useLinksStore.setState({
      status: 'active',
      sort: 'newest',
      tag: '',
      domain: '',
      owner: '',
      revision: 0,
      listeners: new Set(),
    })
  })

  it('updates filters and resets tag, domain, and owner', () => {
    const store = useLinksStore.getState()
    store.setStatus('expired')
    store.setSort('az')
    store.setTag('product')
    store.setDomain('go.example.com')
    store.setOwner('alice@example.com')

    expect(useLinksStore.getState()).toMatchObject({
      status: 'expired',
      sort: 'az',
      tag: 'product',
      domain: 'go.example.com',
      owner: 'alice@example.com',
    })

    useLinksStore.getState().resetFilters()
    expect(useLinksStore.getState()).toMatchObject({
      status: 'expired',
      sort: 'az',
      tag: '',
      domain: '',
      owner: '',
    })
  })

  it('syncs state from parsed query params', () => {
    useLinksStore.getState().syncFromQuery({
      status: 'expired',
      sort: 'oldest',
      tag: 'docs',
      domain: 's.example.com',
      owner: 'bob@example.com',
    })

    expect(useLinksStore.getState()).toMatchObject({
      status: 'expired',
      sort: 'oldest',
      tag: 'docs',
      domain: 's.example.com',
      owner: 'bob@example.com',
    })
  })

  it('notifies subscribers on link mutations and increments revision', () => {
    const received: Array<{ slug: string; type: string }> = []
    const unsubscribe = useLinksStore.getState().subscribeLinkUpdate(({ link, type }) => {
      received.push({ slug: link.slug, type })
    })

    useLinksStore.getState().notifyLinkUpdate(
      {
        id: 'id-1',
        slug: 'promo',
        url: 'https://example.com',
        tags: [],
        createdAt: 1,
        updatedAt: 2,
      },
      'create',
    )

    expect(useLinksStore.getState().revision).toBe(1)
    expect(received).toEqual([{ slug: 'promo', type: 'create' }])

    unsubscribe()
    useLinksStore.getState().notifyLinkUpdate(
      {
        id: 'id-1',
        slug: 'promo',
        url: 'https://example.com',
        tags: [],
        createdAt: 1,
        updatedAt: 3,
      },
      'delete',
    )

    expect(useLinksStore.getState().revision).toBe(2)
    expect(received).toHaveLength(1)
  })
})
