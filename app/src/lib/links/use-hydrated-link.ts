import { useCallback, useEffect, useState } from 'react'

import { APIError, type SinkLink } from '../api/types'
import { useSession } from '../session/provider'
import { useLinksStore } from './provider'

export type HydratedLinkState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; link: SinkLink }

export function useHydratedLink({ id, slug }: { id?: string; slug?: string }) {
  const { api, handleAuthFailure } = useSession()
  const { findLinkById, findLinkBySlug, fetchLinkBySlug, upsertLocal } = useLinksStore()

  const cachedLink =
    (id ? findLinkById(id) : undefined) ?? (slug ? findLinkBySlug(slug) : undefined)

  const targetSlug = slug ?? id
  const [fetched, setFetched] = useState<{ key: string; link: SinkLink | null } | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [refreshKey, setRefreshKey] = useState(0)

  const fetchedForCurrent = targetSlug && fetched?.key === targetSlug ? fetched.link : undefined
  const link = cachedLink ?? fetchedForCurrent ?? undefined
  const resolving = Boolean(!cachedLink && targetSlug && fetchedForCurrent === undefined)

  useEffect(() => {
    if (cachedLink || !targetSlug) return
    const controller = new AbortController()
    void fetchLinkBySlug(targetSlug, controller.signal).then((found) => {
      if (controller.signal.aborted) return
      setFetched({ key: targetSlug, link: found })
    })
    return () => controller.abort()
  }, [cachedLink, fetchLinkBySlug, targetSlug])

  const refresh = useCallback(async () => {
    const querySlug = link?.slug ?? slug
    if (!querySlug) return
    setRefreshing(true)
    setRefreshKey((k) => k + 1)
    try {
      if (api) {
        const fresh = await api.queryLink(querySlug)
        upsertLocal(fresh, { insertIntoList: false })
        setFetched({ key: targetSlug ?? querySlug, link: fresh })
      }
    } catch (err) {
      if (err instanceof APIError && err.code === 'unauthorized') {
        handleAuthFailure()
      }
    } finally {
      setRefreshing(false)
    }
  }, [api, handleAuthFailure, link?.slug, slug, targetSlug, upsertLocal])

  const state: HydratedLinkState = resolving
    ? { status: 'loading' }
    : link
      ? { status: 'ready', link }
      : { status: 'missing' }

  return {
    state,
    refreshing,
    refreshKey,
    refresh,
  }
}
