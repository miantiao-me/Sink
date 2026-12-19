import { createPinia, defineStore, setActivePinia } from 'pinia'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { reactive } from 'vue'
import { useDashboardLinksSearchStore } from '../../app/composables/useDashboardLinksSearchStore'

const { useAPIMock } = vi.hoisted(() => ({
  useAPIMock: vi.fn(async () => []),
}))

vi.mock('#imports', () => ({ defineStore }))
vi.mock('@/utils/api', () => ({ useAPI: useAPIMock }))

describe('dashboard links search store', () => {
  const linksStore = reactive({
    status: 'active',
    tag: undefined as string | undefined,
    domain: undefined as string | undefined,
    owner: undefined as string | undefined,
  })

  beforeEach(() => {
    setActivePinia(createPinia())
    linksStore.status = 'active'
    linksStore.tag = undefined
    linksStore.domain = undefined
    linksStore.owner = undefined
    useAPIMock.mockClear()
    vi.stubGlobal('useDashboardLinksStore', () => linksStore)
    vi.stubGlobal('useRequestURL', () => new URL('https://example.com/dashboard/links'))
    vi.stubGlobal('useRuntimeConfig', () => ({ public: { domains: 'go.example.com' } }))
    vi.stubGlobal('useAppConfig', () => ({
      slugRegex: /^[a-z0-9]+(?:-[a-z0-9]+)*$/i,
      reserveSlug: ['dashboard'],
    }))
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('omits an unselected tag and includes a selected tag', async () => {
    const store = useDashboardLinksSearchStore()

    await store.searchLinks('needle')
    expect(useAPIMock).toHaveBeenLastCalledWith('/api/link/search', {
      query: {
        q: 'needle',
        limit: 20,
        status: 'active',
      },
    })

    linksStore.tag = 'product'
    await store.searchLinks('needle')
    expect(useAPIMock).toHaveBeenLastCalledWith('/api/link/search', {
      query: {
        q: 'needle',
        limit: 20,
        status: 'active',
        tag: 'product',
      },
    })
  })

  it('does not request an empty query', async () => {
    const store = useDashboardLinksSearchStore()

    await store.searchLinks('   ')

    expect(useAPIMock).not.toHaveBeenCalled()
    expect(store.requestStatus).toBe('idle')
  })

  it('checks exact URL duplicates in a request body', async () => {
    const store = useDashboardLinksSearchStore()

    await store.findDuplicateLink('https://example.com/path?ignored=1')

    expect(useAPIMock).toHaveBeenLastCalledWith('/api/link/search', {
      method: 'POST',
      body: {
        url: 'https://example.com/path',
        limit: 20,
      },
    })
  })

  it('distinguishes idle, loading, successful empty, and error states', async () => {
    const store = useDashboardLinksSearchStore()
    let resolveSearch: ((value: []) => void) | undefined
    useAPIMock.mockImplementationOnce(() => new Promise<[]>((resolve) => {
      resolveSearch = resolve
    }))

    const pendingSearch = store.searchLinks('needle')
    expect(store.requestStatus).toBe('loading')
    expect(store.loading).toBe(true)

    resolveSearch?.([])
    await pendingSearch
    expect(store.requestStatus).toBe('success')
    expect(store.loading).toBe(false)
    expect(store.links).toEqual([])

    useAPIMock.mockRejectedValueOnce(new Error('Unavailable'))
    await store.searchLinks('other')
    expect(store.requestStatus).toBe('error')
    expect(store.error).toBe('Unavailable')

    store.invalidateSearch()
    expect(store.requestStatus).toBe('idle')
    expect(store.error).toBeNull()
  })

  it('resolves pasted own short links and long slugs to exact slug queries', async () => {
    const store = useDashboardLinksSearchStore()
    const longSlug = 'spring-sale-newsletter-signup-form-with-extra-segments'

    await store.searchLinks('https://example.com/spring-sale-newsletter-signup-form')
    expect(useAPIMock).toHaveBeenLastCalledWith('/api/link/search', {
      query: {
        slug: 'spring-sale-newsletter-signup-form',
        limit: 20,
        status: 'active',
      },
    })

    linksStore.tag = 'marketing'
    await store.searchLinks('https://go.example.com/promo?utm_source=xhs')
    expect(useAPIMock).toHaveBeenLastCalledWith('/api/link/search', {
      query: {
        slug: 'promo',
        limit: 20,
        status: 'active',
        tag: 'marketing',
      },
    })

    await store.searchLinks(longSlug)
    expect(useAPIMock).toHaveBeenLastCalledWith('/api/link/search', {
      query: {
        slug: longSlug,
        limit: 20,
        status: 'active',
        tag: 'marketing',
      },
    })
  })

  it('keeps links synchronized after edits when searching by full short link', async () => {
    const store = useDashboardLinksSearchStore()
    useAPIMock.mockResolvedValueOnce([{
      slug: 'promo',
      url: 'https://target.example/old',
      tags: [],
    }])

    await store.searchLinks('https://go.example.com/promo')
    expect(store.links).toHaveLength(1)

    store.syncLink({
      id: 'id-1',
      slug: 'promo',
      url: 'https://target.example/new?ref=1',
      comment: 'Updated',
      tags: ['sale'],
      createdAt: 1,
      updatedAt: 2,
    }, 'edit')

    expect(store.links).toEqual([{
      slug: 'promo',
      url: 'https://target.example/new',
      domain: undefined,
      comment: 'Updated',
      expiration: undefined,
      tags: ['sale'],
    }])
  })
})
