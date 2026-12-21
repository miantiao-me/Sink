import { toHostPermissionPattern } from './url'

export async function hasOriginPermission(origin: string): Promise<boolean> {
  if (!browser.permissions?.contains) return true
  try {
    return await browser.permissions.contains({
      origins: [toHostPermissionPattern(origin)],
    })
  } catch {
    return false
  }
}

export async function requestOriginPermission(origin: string): Promise<boolean> {
  if (!browser.permissions?.request) return true
  const pattern = toHostPermissionPattern(origin)
  const alreadyGranted = await hasOriginPermission(origin)
  if (alreadyGranted) return true

  try {
    return await browser.permissions.request({
      origins: [pattern],
    })
  } catch {
    return false
  }
}

export async function removeOriginPermission(origin: string): Promise<void> {
  if (!browser.permissions?.remove) return
  try {
    await browser.permissions.remove({
      origins: [toHostPermissionPattern(origin)],
    })
  } catch {
    // Ignore errors when permission was never granted or cannot be revoked.
  }
}
