import { useCallback, useEffect, useState } from 'react'

import type { Link } from '#shared/schemas/link'
import type { LinkSearchItem } from '#shared/types/link'
import { formatSinkError, queryLinkBySlug, searchLinksByExactUrl, SinkApiError } from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import { hasOriginPermission, requestOriginPermission } from '~/lib/permissions'
import type { InstanceProfile } from '~/lib/storage'
import { isShortenableTabUrl } from '~/lib/url'

export type PopupViewState =
  | { kind: 'loading' }
  | { kind: 'unconfigured' }
  | { kind: 'needs_permission'; origin: string }
  | {
      kind: 'existing'
      tabUrl: string
      matches: LinkSearchItem[]
      selectedSlug: string
      activeLink?: Link
      creatingAnother: boolean
    }
  | { kind: 'ready'; tabUrl: string | null; unsupportedTab: boolean }
  | { kind: 'created'; link: Link; shortUrl: string; copied: boolean }
  | { kind: 'error'; message: string; isAuthError: boolean }

export function usePopupSession(
  ready: boolean,
  activeInstance: InstanceProfile | null,
  t: Translator,
) {
  const [runNonce, setRunNonce] = useState(0)
  const activeRunKey = ready && activeInstance ? `${activeInstance.id}:${runNonce}` : null
  const [resolved, setResolved] = useState<{ key: string; state: PopupViewState } | null>(null)

  const updateCurrentView = useCallback(
    (updater: PopupViewState | ((prev: PopupViewState) => PopupViewState)) => {
      if (!activeRunKey) return
      setResolved((current) => {
        const prevState: PopupViewState =
          current?.key === activeRunKey ? current.state : { kind: 'loading' }
        const nextState = typeof updater === 'function' ? updater(prevState) : updater
        return { key: activeRunKey, state: nextState }
      })
    },
    [activeRunKey],
  )

  useEffect(() => {
    if (!ready || !activeInstance || !activeRunKey) return

    const controller = new AbortController()
    let active = true

    async function bootstrap(): Promise<void> {
      if (!activeInstance || !activeRunKey) return

      const permitted = await hasOriginPermission(activeInstance.origin)
      if (!active) return
      if (!permitted) {
        setResolved({
          key: activeRunKey,
          state: { kind: 'needs_permission', origin: activeInstance.origin },
        })
        return
      }

      const [tab] = await browser.tabs.query({ active: true, currentWindow: true })
      if (!active) return

      const rawUrl = tab?.url
      if (!isShortenableTabUrl(rawUrl)) {
        setResolved({
          key: activeRunKey,
          state: { kind: 'ready', tabUrl: null, unsupportedTab: true },
        })
        return
      }

      try {
        const matches = await searchLinksByExactUrl(activeInstance, rawUrl, 5, controller.signal)
        if (!active) return

        const primary = matches[0]
        if (!primary) {
          setResolved({
            key: activeRunKey,
            state: { kind: 'ready', tabUrl: rawUrl, unsupportedTab: false },
          })
          return
        }

        setResolved({
          key: activeRunKey,
          state: {
            kind: 'existing',
            tabUrl: rawUrl,
            matches,
            selectedSlug: primary.slug,
            creatingAnother: false,
          },
        })

        // Hydrate full link record (including `id` for analytics) without blocking first paint.
        const fullLink = await queryLinkBySlug(
          activeInstance,
          primary.slug,
          controller.signal,
        ).catch(() => undefined)
        if (!active || !fullLink) return
        setResolved((current) => {
          if (current?.key !== activeRunKey) return current
          const prev = current.state
          if (prev.kind !== 'existing' || prev.selectedSlug !== primary.slug) return current
          return { key: activeRunKey, state: { ...prev, activeLink: fullLink } }
        })
      } catch (error) {
        if (!active || (error instanceof DOMException && error.name === 'AbortError')) return
        setResolved({
          key: activeRunKey,
          state: {
            kind: 'error',
            message: formatSinkError(error, t),
            isAuthError: error instanceof SinkApiError && error.code === 'unauthorized',
          },
        })
      }
    }

    void bootstrap()
    return () => {
      active = false
      controller.abort()
    }
  }, [ready, activeInstance, activeRunKey, t])

  const view: PopupViewState = (() => {
    if (!ready) return { kind: 'loading' }
    if (!activeInstance) return { kind: 'unconfigured' }
    return resolved?.key === activeRunKey ? resolved.state : { kind: 'loading' }
  })()

  const retry = useCallback(() => setRunNonce((n) => n + 1), [])

  const grantPermission = useCallback(async (origin: string) => {
    const granted = await requestOriginPermission(origin)
    if (granted) setRunNonce((n) => n + 1)
  }, [])

  const selectExistingSlug = useCallback(
    async (slug: string) => {
      if (!activeInstance) return
      updateCurrentView((prev) =>
        prev.kind === 'existing' ? { ...prev, selectedSlug: slug, activeLink: undefined } : prev,
      )
      const fullLink = await queryLinkBySlug(activeInstance, slug).catch(() => undefined)
      if (!fullLink) return
      updateCurrentView((prev) =>
        prev.kind === 'existing' && prev.selectedSlug === slug
          ? { ...prev, activeLink: fullLink }
          : prev,
      )
    },
    [activeInstance, updateCurrentView],
  )

  const setCreatingAnother = useCallback(
    (creatingAnother: boolean) => {
      updateCurrentView((prev) => (prev.kind === 'existing' ? { ...prev, creatingAnother } : prev))
    },
    [updateCurrentView],
  )

  const markCreated = useCallback(
    (result: { link: Link; shortUrl: string; copied: boolean }) => {
      updateCurrentView({ kind: 'created', ...result })
    },
    [updateCurrentView],
  )

  const resetToReady = useCallback(() => {
    updateCurrentView({ kind: 'ready', tabUrl: '', unsupportedTab: false })
  }, [updateCurrentView])

  return {
    view,
    retry,
    grantPermission,
    selectExistingSlug,
    setCreatingAnother,
    markCreated,
    resetToReady,
  }
}
