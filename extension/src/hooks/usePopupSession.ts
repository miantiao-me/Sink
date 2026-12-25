import { useCallback, useEffect, useRef, useState } from 'react'

import type { Link } from '#shared/schemas/link'
import type { LinkSearchItem } from '#shared/types/link'
import { toast } from '#shared/utils/browser-toast'
import { duplicateTarget } from '#shared/utils/domain'
import { formatSinkError, queryLinkBySlug, searchLinksByExactUrl, SinkApiError } from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import { hasOriginPermission, requestOriginPermission } from '~/lib/permissions'
import { readPopupTarget } from '~/lib/popup-target'
import type { InstanceProfile } from '~/lib/storage'
import { buildShortUrl, isShortenableTabUrl } from '~/lib/url'

export type PopupViewState =
  | { kind: 'loading' }
  | { kind: 'unconfigured' }
  | { kind: 'needs_permission'; origin: string }
  | {
      kind: 'existing'
      tabUrl: string
      tabTitle?: string
      matches: LinkSearchItem[]
      selectedSlug: string
      activeLink?: Link
      creatingAnother: boolean
    }
  | { kind: 'ready'; tabUrl: string | null; tabTitle?: string }
  | { kind: 'created'; link: Link; shortUrl: string; copied: boolean }
  | { kind: 'error'; message: string; isAuthError: boolean }

// A popup can reverify permissions or switch instances without losing the clicked link.
const popupTarget = readPopupTarget()

async function loadPopupView(
  instance: InstanceProfile,
  signal: AbortSignal,
): Promise<PopupViewState> {
  if (!(await hasOriginPermission(instance.origin))) {
    return { kind: 'needs_permission', origin: instance.origin }
  }
  signal.throwIfAborted()
  const tab = await popupTarget
  const tabUrl = tab?.url
  const tabTitle = tab?.title?.trim() || undefined
  if (!isShortenableTabUrl(tabUrl)) return { kind: 'ready', tabUrl: null, tabTitle }

  const matches = await searchLinksByExactUrl(
    instance,
    duplicateTarget(tabUrl) ?? tabUrl,
    5,
    signal,
  )
  const primary = matches[0]
  if (!primary) return { kind: 'ready', tabUrl, tabTitle }
  return {
    kind: 'existing',
    tabUrl,
    tabTitle,
    matches,
    selectedSlug: primary.slug,
    creatingAnother: false,
  }
}

export function usePopupSession(
  ready: boolean,
  activeInstance: InstanceProfile | null,
  t: Translator,
) {
  const [runNonce, setRunNonce] = useState(0)
  const activeRunKey =
    ready && activeInstance
      ? `${activeInstance.id}:${activeInstance.origin}:${activeInstance.lastVerifiedAt}:${runNonce}`
      : null
  const [resolved, setResolved] = useState<{ key: string; state: PopupViewState } | null>(null)
  const latestRef = useRef({ activeInstance, t })

  useEffect(() => {
    latestRef.current = { activeInstance, t }
  })

  const updateCurrentView = useCallback(
    (updater: PopupViewState | ((prev: PopupViewState) => PopupViewState)) => {
      if (!activeRunKey) return
      setResolved((current) => {
        if (current?.key !== activeRunKey) return current
        const state = typeof updater === 'function' ? updater(current.state) : updater
        return { key: activeRunKey, state }
      })
    },
    [activeRunKey],
  )

  useEffect(() => {
    const instance = latestRef.current.activeInstance
    if (!instance || !activeRunKey) return
    const controller = new AbortController()
    void loadPopupView(instance, controller.signal)
      .then((state) => {
        if (!controller.signal.aborted) setResolved({ key: activeRunKey, state })
      })
      .catch((error) => {
        if (controller.signal.aborted) return
        setResolved({
          key: activeRunKey,
          state: {
            kind: 'error',
            message: formatSinkError(error, latestRef.current.t),
            isAuthError:
              error instanceof SinkApiError &&
              ['unauthorized', 'access', 'forbidden'].includes(error.code),
          },
        })
      })
    return () => controller.abort()
  }, [activeRunKey])

  const view: PopupViewState = (() => {
    if (!ready) return { kind: 'loading' }
    if (!activeInstance) return { kind: 'unconfigured' }
    return resolved?.key === activeRunKey ? resolved.state : { kind: 'loading' }
  })()

  const retry = useCallback(() => setRunNonce((n) => n + 1), [])

  const grantPermission = useCallback(async (origin: string) => {
    const granted = await requestOriginPermission(origin)
    if (granted) setRunNonce((n) => n + 1)
    else toast.error(latestRef.current.t('options.form.permission_denied', { origin }))
  }, [])

  const selectExistingSlug = useCallback(
    (slug: string) => {
      updateCurrentView((prev) =>
        prev.kind === 'existing' && prev.selectedSlug !== slug
          ? { ...prev, selectedSlug: slug, activeLink: undefined }
          : prev,
      )
    },
    [updateCurrentView],
  )

  const pendingSlug = view.kind === 'existing' && !view.activeLink ? view.selectedSlug : null
  useEffect(() => {
    const instance = latestRef.current.activeInstance
    if (!instance || !pendingSlug) return
    const controller = new AbortController()
    void queryLinkBySlug(instance, pendingSlug, controller.signal)
      .then((link) => {
        if (controller.signal.aborted) return
        updateCurrentView((prev) =>
          prev.kind === 'existing' && prev.selectedSlug === pendingSlug && !prev.activeLink
            ? { ...prev, activeLink: link }
            : prev,
        )
      })
      .catch(() => {
        // Search results still support copying and editing without the analytics ID.
      })
    return () => controller.abort()
  }, [activeRunKey, pendingSlug, updateCurrentView])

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
    updateCurrentView({ kind: 'ready', tabUrl: '' })
  }, [updateCurrentView])

  const updateLink = useCallback(
    (updated: Link) => {
      updateCurrentView((prev) => {
        const instance = latestRef.current.activeInstance
        if (prev.kind === 'created' && prev.link.slug === updated.slug) {
          return {
            ...prev,
            link: updated,
            shortUrl: instance
              ? buildShortUrl(instance.origin, updated.slug, updated.domain)
              : prev.shortUrl,
          }
        }
        if (prev.kind === 'existing') {
          return {
            ...prev,
            activeLink: prev.selectedSlug === updated.slug ? updated : prev.activeLink,
            matches: prev.matches.map((item) =>
              item.slug === updated.slug
                ? {
                    ...item,
                    url: updated.url,
                    domain: updated.domain,
                    comment: updated.comment,
                    tags: updated.tags,
                  }
                : item,
            ),
          }
        }
        return prev
      })
    },
    [updateCurrentView],
  )

  return {
    view,
    retry,
    grantPermission,
    selectExistingSlug,
    setCreatingAnother,
    markCreated,
    resetToReady,
    updateLink,
  }
}
