import * as Clipboard from 'expo-clipboard'
import { useIsFocused } from 'expo-router'
import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Platform } from 'react-native'

import { isAppCopiedText, isRecentAppClipboardWrite } from '../clipboard'
import { isOwnInstanceUrl, parseClipboardURL } from '../formatters'

export type ClipboardOfferState =
  | { status: 'hidden' }
  | { status: 'available'; previewUrl: string | null }

export type ClipboardResolveResult =
  | { kind: 'url'; url: string }
  | { kind: 'alreadyShort' }
  | { kind: 'invalid' }

/**
 * Probes the system clipboard when the Links screen is focused and active.
 * - On iOS 16+, only calls `hasUrlAsync()` during passive probing so returning to
 *   the app never triggers unsolicited system paste permission banners; actual
 *   clipboard reads happen only when the user explicitly taps the banner.
 * - On Android, reads the URL directly and suppresses app-originated or own-domain URLs.
 */
export function useClipboardUrl(blockedHosts: readonly string[]) {
  const isFocused = useIsFocused()
  const [offer, setOffer] = useState<ClipboardOfferState>({ status: 'hidden' })
  const dismissedUrl = useRef<string | null>(null)
  const iosDismissed = useRef(false)
  const revision = useRef<symbol | null>(null)

  useEffect(() => {
    if (!isFocused) return
    let timer: ReturnType<typeof setTimeout> | undefined

    async function probe(id: symbol) {
      if (AppState.currentState !== 'active' || isRecentAppClipboardWrite()) return
      try {
        if (Platform.OS === 'ios') {
          if (iosDismissed.current) return
          const available = await Clipboard.hasUrlAsync()
          if (id === revision.current) {
            setOffer(available ? { status: 'available', previewUrl: null } : { status: 'hidden' })
          }
          return
        }
        const url = parseClipboardURL(await Clipboard.getStringAsync())
        if (id !== revision.current) return
        if (
          !url ||
          isAppCopiedText(url) ||
          isOwnInstanceUrl(url, blockedHosts) ||
          url === dismissedUrl.current
        ) {
          setOffer({ status: 'hidden' })
          return
        }
        setOffer({ status: 'available', previewUrl: url })
      } catch {
        if (id === revision.current) setOffer({ status: 'hidden' })
      }
    }

    function schedule() {
      const id = Symbol()
      revision.current = id
      clearTimeout(timer)
      setOffer({ status: 'hidden' })
      // Android may resume before its window has focus. Coalesce focus and resume into one read.
      if (Platform.OS === 'android') timer = setTimeout(() => void probe(id), 280)
      else void probe(id)
    }

    schedule()
    const change = AppState.addEventListener('change', (state) => {
      if (state === 'background') iosDismissed.current = false
      schedule()
    })
    const focus = Platform.OS === 'android' ? AppState.addEventListener('focus', schedule) : null
    const clip = Clipboard.addClipboardListener(() => {
      iosDismissed.current = isRecentAppClipboardWrite()
      schedule()
    })
    return () => {
      revision.current = null
      clearTimeout(timer)
      change.remove()
      focus?.remove()
      clip.remove()
    }
  }, [blockedHosts, isFocused])

  const dismiss = useCallback(() => {
    revision.current = null
    if (offer.status === 'available') dismissedUrl.current = offer.previewUrl
    iosDismissed.current = true
    setOffer({ status: 'hidden' })
  }, [offer])

  const consumeUrl = useCallback(async (): Promise<ClipboardResolveResult> => {
    if (offer.status !== 'available') return { kind: 'invalid' }
    dismiss()
    const url =
      offer.previewUrl ?? parseClipboardURL((await Clipboard.getUrlAsync().catch(() => null)) ?? '')
    if (!url) return { kind: 'invalid' }
    if (isAppCopiedText(url) || isOwnInstanceUrl(url, blockedHosts)) {
      return { kind: 'alreadyShort' }
    }
    return { kind: 'url', url }
  }, [blockedHosts, dismiss, offer])

  return { offer, dismiss, consumeUrl }
}
