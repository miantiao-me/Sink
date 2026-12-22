import type { H3Event } from 'nitro/h3'

import { APP_CONFIG } from '#shared/config/app'

import { getRuntimeConfig } from '../config/runtime'

export function getExpiration(event: H3Event, expiration: number | undefined) {
  const { previewMode } = getRuntimeConfig(event).public
  if (previewMode) {
    const { previewTTL } = APP_CONFIG
    const previewExpiration = Math.floor(Date.now() / 1000) + previewTTL
    if (!expiration || expiration > previewExpiration)
      expiration = Math.floor(Date.now() / 1000) + previewTTL
  }

  return expiration
}

export function isValidTimezone(tz: string): boolean {
  try {
    new Intl.DateTimeFormat(undefined, { timeZone: tz }).resolvedOptions()
    return true
  } catch {
    return false
  }
}

export function getSafeTimezone(tz: string): string {
  return isValidTimezone(tz) ? tz : 'Etc/UTC'
}
