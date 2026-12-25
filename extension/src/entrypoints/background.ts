import { duplicateTarget } from '#shared/utils/domain'
import { createLink, formatSinkError, searchLinksByExactUrl } from '~/lib/client'
import { copyTextInTab } from '~/lib/clipboard'
import { resolveLocale, translate } from '~/lib/i18n'
import { broadcastLinkMutated, openSidePanelForCurrentWindow } from '~/lib/messages'
import { hasOriginPermission } from '~/lib/permissions'
import { openShortenPopup, registerPopupTargets } from '~/lib/popup-target'
import { getActiveInstance, preferencesStorage } from '~/lib/storage'
import { buildShortUrl, isShortenableTabUrl } from '~/lib/url'

const MENU_QUICK_SHORTEN = 'sink-quick-shorten'
const MENU_SHORTEN_LINK = 'sink-shorten-link'
const MENU_OPEN_SIDEPANEL = 'sink-open-sidepanel'

async function getTranslator() {
  const prefs = await preferencesStorage.getValue()
  const locale = resolveLocale(prefs.locale)
  return (key: Parameters<typeof translate>[1], vars?: Record<string, string | number>) =>
    translate(locale, key, vars)
}

async function notify(title: string, message: string): Promise<void> {
  if (!browser.notifications?.create) return
  try {
    await browser.notifications.create({
      type: 'basic',
      iconUrl: browser.runtime.getURL('/icon/128.png'),
      title,
      message,
    })
  } catch {
    // Notifications may be disabled by OS or browser settings.
  }
}

let menuSyncQueue: Promise<void> = Promise.resolve()

function registerContextMenus(): Promise<void> {
  menuSyncQueue = menuSyncQueue
    .catch(() => {})
    .then(async () => {
      if (!browser.contextMenus) return
      const prefs = await preferencesStorage.getValue()
      const locale = resolveLocale(prefs.locale)

      try {
        await browser.contextMenus.removeAll()
      } catch {
        // Continue creating menu entries even if clear fails.
      }

      browser.contextMenus.create({
        id: prefs.quickShortenMenu ? MENU_QUICK_SHORTEN : MENU_SHORTEN_LINK,
        title: translate(locale, 'bg.menu.shorten_link'),
        contexts: ['page', 'link'],
      })
      const actionContext =
        browser.runtime.getManifest().manifest_version === 2 ? 'browser_action' : 'action'

      browser.contextMenus.create({
        id: MENU_OPEN_SIDEPANEL,
        title: translate(locale, 'bg.menu.open_sidepanel'),
        contexts: [actionContext],
      })
    })
  return menuSyncQueue
}

async function quickShortenUrl(rawUrl: string | undefined, tabId?: number): Promise<void> {
  const t = await getTranslator()

  if (!isShortenableTabUrl(rawUrl)) {
    await notify(t('bg.notify.error_title'), t('bg.notify.unsupported'))
    return
  }

  const instance = await getActiveInstance()
  if (!instance) {
    await notify(t('bg.notify.error_title'), t('bg.notify.unconfigured'))
    void browser.runtime.openOptionsPage()
    return
  }

  const permitted = await hasOriginPermission(instance.origin)
  if (!permitted) {
    await notify(t('bg.notify.error_title'), t('bg.notify.permission', { origin: instance.origin }))
    void browser.runtime.openOptionsPage()
    return
  }

  try {
    const existing = await searchLinksByExactUrl(instance, duplicateTarget(rawUrl) ?? rawUrl, 1)
    let shortUrl: string

    if (existing[0]) {
      shortUrl = buildShortUrl(instance.origin, existing[0].slug, existing[0].domain)
    } else {
      const created = await createLink(instance, {
        url: rawUrl,
        domain: instance.defaultDomain,
      })
      shortUrl = created.shortLink
      broadcastLinkMutated(instance.origin)
    }

    const copied = await copyTextInTab(tabId, shortUrl)
    await notify(copied ? t('bg.notify.copied_title') : t('bg.notify.created_title'), shortUrl)
  } catch (error) {
    await notify(t('bg.notify.error_title'), formatSinkError(error, t))
  }
}

export default defineBackground(() => {
  registerPopupTargets()
  browser.runtime.onInstalled.addListener(() => {
    void registerContextMenus()
  })

  browser.runtime.onStartup?.addListener(() => {
    void registerContextMenus()
  })

  preferencesStorage.watch((next, prev) => {
    if (next?.locale !== prev?.locale || next?.quickShortenMenu !== prev?.quickShortenMenu) {
      void registerContextMenus()
    }
  })

  browser.contextMenus?.onClicked.addListener((info, tab) => {
    if (info.menuItemId === MENU_OPEN_SIDEPANEL) {
      void openSidePanelForCurrentWindow()
      return
    }
    const url = info.linkUrl ?? info.pageUrl ?? tab?.url
    if (info.menuItemId === MENU_QUICK_SHORTEN) {
      void quickShortenUrl(url, tab?.id)
    } else if (info.menuItemId === MENU_SHORTEN_LINK && tab?.id != null) {
      void openShortenPopup(tab.id, url, info.linkUrl ? undefined : tab.title)
    }
  })

  browser.commands?.onCommand.addListener((command) => {
    if (command === 'open-sidepanel') {
      void openSidePanelForCurrentWindow()
      return
    }
    if (command === 'quick-shorten') {
      void browser.tabs.query({ active: true, currentWindow: true }).then(([tab]) => {
        void quickShortenUrl(tab?.url, tab?.id)
      })
    }
  })
})
