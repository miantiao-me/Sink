import type { LinkUpdateType } from '@/types'
import type { DashboardLink, DashboardLinkSearchItem } from '@/types/dashboard-links'
import { computed, readonly, ref, shallowRef } from 'vue'
import { defineStore } from '#imports'
import { UNASSIGNED_OWNER } from '#shared/types/link'
import { matchesLinkSearchSelector, stripUrlQuery } from '#shared/utils/link-search'
import { useAPI } from '@/utils/api'
import { useLinkSearchSelector } from './useLinkSearchSelector'

export const useDashboardLinksSearchStore = defineStore('dashboard-links-search', () => {
  const linksStore = useDashboardLinksStore()
  const resolveSearchSelector = useLinkSearchSelector()
  const links = ref<DashboardLinkSearchItem[]>([])
  const query = shallowRef('')
  const requestStatus = shallowRef<'idle' | 'loading' | 'success' | 'error'>('idle')
  const error = shallowRef<string | null>(null)
  let searchGeneration = 0

  const loading = computed(() => requestStatus.value === 'loading')

  function invalidateSearch(searchQuery = '') {
    searchGeneration++
    query.value = searchQuery.trim()
    links.value = []
    requestStatus.value = 'idle'
    error.value = null
  }

  async function searchLinks(searchQuery: string): Promise<DashboardLinkSearchItem[]> {
    const normalizedQuery = searchQuery.trim()
    const selector = resolveSearchSelector(normalizedQuery)
    if (!selector) {
      invalidateSearch()
      return []
    }

    const generation = ++searchGeneration
    query.value = normalizedQuery
    requestStatus.value = 'loading'
    error.value = null
    try {
      const data = await useAPI<DashboardLinkSearchItem[]>('/api/link/search', {
        query: {
          ...selector,
          limit: 20,
          status: linksStore.status,
          ...(linksStore.tag ? { tag: linksStore.tag } : {}),
          ...(linksStore.domain ? { domain: linksStore.domain } : {}),
          ...(linksStore.owner ? { owner: linksStore.owner } : {}),
        },
      })
      if (generation === searchGeneration) {
        links.value = data
        requestStatus.value = 'success'
      }
      return data
    }
    catch (cause) {
      if (generation === searchGeneration) {
        console.error(cause)
        links.value = []
        error.value = cause instanceof Error ? cause.message : String(cause)
        requestStatus.value = 'error'
      }
      return []
    }
  }

  function syncLink(link: DashboardLink, type: LinkUpdateType) {
    if (type === 'delete') {
      links.value = links.value.filter(item => item.slug !== link.slug)
      return
    }

    const nextLink: DashboardLinkSearchItem = {
      slug: link.slug,
      url: stripUrlQuery(link.url) ?? link.url,
      domain: link.domain,
      comment: link.comment,
      expiration: link.expiration,
      tags: link.tags,
    }
    const selector = resolveSearchSelector(query.value)
    const isExpired = Boolean(nextLink.expiration && nextLink.expiration <= Math.floor(Date.now() / 1000))
    const matchesOwner = !linksStore.owner
      || (linksStore.owner === UNASSIGNED_OWNER ? !link.ownerEmail : link.ownerEmail === linksStore.owner)
    const matchesCurrentFilters = (linksStore.status === 'expired') === isExpired
      && (!linksStore.tag || nextLink.tags?.includes(linksStore.tag))
      && (!linksStore.domain || nextLink.domain === linksStore.domain)
      && matchesOwner
    const matchesCurrentQuery = matchesCurrentFilters
      && matchesLinkSearchSelector(nextLink, selector)
    const index = links.value.findIndex(item => item.slug === link.slug)
    if (index === -1) {
      if (matchesCurrentQuery)
        links.value = [...links.value, nextLink].slice(0, 20)
      return
    }

    links.value = matchesCurrentQuery
      ? links.value.map(item => item.slug === link.slug ? nextLink : item)
      : links.value.filter(item => item.slug !== link.slug)
  }

  async function findDuplicateLink(url: string, currentSlug?: string): Promise<DashboardLinkSearchItem | undefined> {
    const targetUrl = stripUrlQuery(url)
    if (!targetUrl)
      return undefined

    const matches = await useAPI<DashboardLinkSearchItem[]>('/api/link/search', {
      method: 'POST',
      body: {
        url: targetUrl,
        limit: 20,
      },
    })
    return matches.find(link => link.slug !== currentSlug)
  }

  return {
    links,
    query,
    loading,
    requestStatus: readonly(requestStatus),
    error: readonly(error),
    invalidateSearch,
    searchLinks,
    syncLink,
    findDuplicateLink,
  }
})
