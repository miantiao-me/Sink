import { create } from 'zustand'

import type { LinkSortBy, LinkUpdateType } from '@/types'
import type { DashboardLink, DashboardLinkStatus } from '@/types/dashboard-links'

export interface LinkUpdateEvent {
  link: DashboardLink
  type: LinkUpdateType
}

type LinkUpdateListener = (event: LinkUpdateEvent) => void

interface LinksState {
  status: DashboardLinkStatus
  sort: LinkSortBy
  tag: string
  domain: string
  owner: string
  revision: number
  listeners: Set<LinkUpdateListener>
  setStatus: (status: DashboardLinkStatus) => void
  setSort: (sort: LinkSortBy) => void
  setTag: (tag: string) => void
  setDomain: (domain: string) => void
  setOwner: (owner: string) => void
  resetFilters: () => void
  syncFromQuery: (state: {
    status: DashboardLinkStatus
    sort: LinkSortBy
    tag?: string
    domain?: string
    owner?: string
  }) => void
  notifyLinkUpdate: (link: DashboardLink, type: LinkUpdateType) => void
  subscribeLinkUpdate: (listener: LinkUpdateListener) => () => void
}

export const useLinksStore = create<LinksState>((set, get) => ({
  status: 'active',
  sort: 'newest',
  tag: '',
  domain: '',
  owner: '',
  revision: 0,
  listeners: new Set(),

  setStatus: (status) => set({ status }),
  setSort: (sort) => set({ sort }),
  setTag: (tag) => set({ tag }),
  setDomain: (domain) => set({ domain }),
  setOwner: (owner) => set({ owner }),
  resetFilters: () => set({ tag: '', domain: '', owner: '' }),

  syncFromQuery(next) {
    set({
      status: next.status,
      sort: next.sort,
      tag: next.tag ?? '',
      domain: next.domain ?? '',
      owner: next.owner ?? '',
    })
  },

  notifyLinkUpdate(link, type) {
    set((state) => ({ revision: state.revision + 1 }))
    for (const listener of get().listeners) listener({ link, type })
  },

  subscribeLinkUpdate(listener) {
    const listeners = get().listeners
    listeners.add(listener)
    return () => {
      listeners.delete(listener)
    }
  },
}))
