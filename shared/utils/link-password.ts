export const LINK_PASSWORD_HASH_PREFIX = 'sink-pwd:v1:'
export const LINK_PASSWORD_MASK_PREFIX = '__SINK_MASKED__'
export const LINK_PASSWORD_MIN_TAIL_LENGTH = 6
export const LINK_PASSWORD_NO_TAIL_MARKER = '-'
export const LINK_PASSWORD_MASK_FALLBACK = '••••••••'

const textDecoder = new TextDecoder()

export function isMaskedLinkPassword(password: string): boolean {
  return password.startsWith(LINK_PASSWORD_MASK_PREFIX)
}

export function isHashedLinkPassword(password: string): boolean {
  return password.startsWith(LINK_PASSWORD_HASH_PREFIX)
}

function decodeBase64Url(value: string): string | undefined {
  try {
    const base64 = value.replaceAll('-', '+').replaceAll('_', '/')
    const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
    return textDecoder.decode(bytes)
  } catch {
    return undefined
  }
}

export function getLinkPasswordTail(password: string): string {
  if (!isHashedLinkPassword(password)) {
    const chars = Array.from(password)
    return chars.length >= LINK_PASSWORD_MIN_TAIL_LENGTH ? chars.slice(-3).join('') : ''
  }

  const parts = password.slice(LINK_PASSWORD_HASH_PREFIX.length).split(':')
  const tail = parts[3]
  if (!tail || tail === LINK_PASSWORD_NO_TAIL_MARKER) return ''

  return decodeBase64Url(tail) ?? ''
}

export function maskLinkPassword(password: string): string {
  const tail = getLinkPasswordTail(password)
  return `${LINK_PASSWORD_MASK_PREFIX}${tail ? `•••${tail}` : LINK_PASSWORD_MASK_FALLBACK}`
}

export function formatMaskedLinkPasswordPlaceholder(password: string): string {
  return isMaskedLinkPassword(password)
    ? password.slice(LINK_PASSWORD_MASK_PREFIX.length) || LINK_PASSWORD_MASK_FALLBACK
    : ''
}
