/**
 * Copies text from an extension page (Popup / Side Panel / Options) via the
 * Async Clipboard API with a focused-textarea fallback for restricted contexts.
 */
export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false

  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return legacyCopyText(text)
  }
}

function legacyCopyText(text: string): boolean {
  if (typeof document === 'undefined') return false
  const previousFocus = document.activeElement as HTMLElement | null
  const field = document.createElement('textarea')
  field.value = text
  field.setAttribute('readonly', '')
  field.style.cssText = 'position:fixed;inset-block-start:0;opacity:0;pointer-events:none'
  document.body.append(field)
  field.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
    previousFocus?.focus({ preventScroll: true })
  }
}

/**
 * Copies text from a MV3 service worker by executing a minimal clipboard write
 * inside the active tab (only requires `activeTab` + `scripting`, never `<all_urls>`).
 */
export async function copyTextInTab(tabId: number | undefined, text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)
      return true
    } catch {
      // Service workers do not have document focus; fall through to active tab script.
    }
  }

  if (tabId === undefined || !browser.scripting?.executeScript) return false

  try {
    const results = await browser.scripting.executeScript({
      target: { tabId },
      args: [text],
      func: async (value: string) => {
        try {
          await navigator.clipboard.writeText(value)
          return true
        } catch {
          const area = document.createElement('textarea')
          area.value = value
          area.setAttribute('readonly', '')
          area.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
          document.body.append(area)
          area.select()
          const copied = document.execCommand('copy')
          area.remove()
          return copied
        }
      },
    })
    return Boolean(results?.[0]?.result)
  } catch {
    return false
  }
}
