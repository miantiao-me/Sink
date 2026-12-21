export type ExtensionMessage =
  | { type: 'LINK_MUTATED'; origin: string }
  | { type: 'OPEN_SIDEPANEL'; windowId?: number }

export function broadcastLinkMutated(origin: string): void {
  void browser.runtime
    .sendMessage({ type: 'LINK_MUTATED', origin } satisfies ExtensionMessage)
    .catch(() => {
      // No active listeners (e.g. side panel closed).
    })
}

export async function openSidePanelForCurrentWindow(): Promise<boolean> {
  try {
    const currentWindow = await browser.windows.getCurrent()
    const chromeSidePanel = (
      globalThis as {
        chrome?: {
          sidePanel?: { open?: (options: { windowId: number }) => Promise<void> }
        }
      }
    ).chrome?.sidePanel

    if (chromeSidePanel?.open && currentWindow.id !== undefined) {
      await chromeSidePanel.open({ windowId: currentWindow.id })
      return true
    }

    const firefoxSidebar = (
      browser as unknown as { sidebarAction?: { open?: () => Promise<void> } }
    ).sidebarAction
    if (firefoxSidebar?.open) {
      await firefoxSidebar.open()
      return true
    }
  } catch {
    // Fall through to opening the side panel page in a tab if native side panel is unavailable.
  }

  try {
    await browser.tabs.create({ url: browser.runtime.getURL('/sidepanel.html') })
    return true
  } catch {
    return false
  }
}
