import { isShortenableTabUrl } from './url'

interface PopupTarget {
  url?: string
  title?: string
}

const targets = new Map<number, PopupTarget>()

export function registerPopupTargets() {
  browser.runtime.onMessage.addListener((message, _sender, respond) => {
    if (message?.type !== 'TAKE_POPUP_TARGET') return
    const target = targets.get(message.tabId)
    targets.delete(message.tabId)
    respond(target ?? null)
  })
}

export async function openShortenPopup(tabId: number, url?: string, title?: string) {
  // Keep target URLs out of storage and extension page history.
  const target = { url, title }
  targets.set(tabId, target)
  setTimeout(() => {
    if (targets.get(tabId) === target) targets.delete(tabId)
  }, 10000)

  try {
    // Firefox requires openPopup to run directly in the menu click handler.
    const action =
      browser.runtime.getManifest().manifest_version === 2 ? browser.browserAction : browser.action
    if ('openPopup' in action && typeof action.openPopup === 'function') {
      await action.openPopup()
      return
    }
  } catch {
    // The browser may disallow opening the toolbar popup in this window.
  }
  await browser.windows.create({
    type: 'popup',
    url: browser.runtime.getURL('/popup.html') + '#' + tabId,
    width: 412,
    height: 540,
  })
}

export async function readPopupTarget(): Promise<PopupTarget> {
  const source = window.location.hash.slice(1)
  const [tab] = source ? [] : await browser.tabs.query({ active: true, currentWindow: true })
  const tabId = source ? Number(source) : tab?.id
  const target: PopupTarget | null =
    tabId == null
      ? null
      : await browser.runtime.sendMessage({ type: 'TAKE_POPUP_TARGET', tabId }).catch(() => null)
  if (target) return target
  if (source || !isShortenableTabUrl(tab?.url)) return {}
  return { url: tab.url, title: tab.title }
}
