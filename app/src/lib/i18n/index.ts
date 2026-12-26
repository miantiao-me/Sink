import arSaMessages from '@/locales/ar-SA.json'
import deDeMessages from '@/locales/de-DE.json'
import enUsMessages from '@/locales/en-US.json'
import frFrMessages from '@/locales/fr-FR.json'
import idIdMessages from '@/locales/id-ID.json'
import itItMessages from '@/locales/it-IT.json'
import jaJpMessages from '@/locales/ja-JP.json'
import koKrMessages from '@/locales/ko-KR.json'
import ptBrMessages from '@/locales/pt-BR.json'
import ptPtMessages from '@/locales/pt-PT.json'
import viVnMessages from '@/locales/vi-VN.json'
import zhCnMessages from '@/locales/zh-CN.json'
import zhTwMessages from '@/locales/zh-TW.json'

import { getFormatLocale } from '../../../../shared/config/locales'

/**
 * Canonical 13-locale registry mirrored with root `i18n/config.json`
 * and verified by `pnpm locales:check`.
 */
export const APP_LOCALES = [
  { code: 'en-US', name: 'English', emoji: '🇺🇸' },
  { code: 'zh-CN', name: '简体中文', emoji: '🇨🇳' },
  { code: 'zh-TW', name: '繁體中文', emoji: '🇹🇼' },
  { code: 'ja-JP', name: '日本語', emoji: '🇯🇵' },
  { code: 'ko-KR', name: '한국어', emoji: '🇰🇷' },
  { code: 'de-DE', name: 'Deutsch', emoji: '🇩🇪' },
  { code: 'fr-FR', name: 'Français', emoji: '🇫🇷' },
  { code: 'id-ID', name: 'Bahasa Indonesia', emoji: '🇮🇩' },
  { code: 'it-IT', name: 'Italiano', emoji: '🇮🇹' },
  { code: 'pt-BR', name: 'Português (BR)', emoji: '🇧🇷' },
  { code: 'pt-PT', name: 'Português (PT)', emoji: '🇵🇹' },
  { code: 'vi-VN', name: 'Tiếng Việt', emoji: '🇻🇳' },
  { code: 'ar-SA', name: 'العربية', emoji: '🇸🇦' },
] as const

export type AppLocaleMeta = (typeof APP_LOCALES)[number]
export type AppLocale = AppLocaleMeta['code']
export type LocalePreference = 'auto' | AppLocale
export type AppMessageKey = keyof typeof enUsMessages

export const DEFAULT_APP_LOCALE: AppLocale = 'en-US'

const LOCALE_BY_LOWER = new Map<string, AppLocale>(
  APP_LOCALES.map((item) => [item.code.toLowerCase(), item.code]),
)

const LOCALE_BY_PRIMARY = new Map<string, AppLocale>()
for (const item of APP_LOCALES) {
  const primary = item.code.toLowerCase().split('-')[0]
  if (primary && !LOCALE_BY_PRIMARY.has(primary)) {
    LOCALE_BY_PRIMARY.set(primary, item.code)
  }
}

const MESSAGES: Record<AppLocale, Record<AppMessageKey, string>> = {
  'en-US': enUsMessages,
  'zh-CN': zhCnMessages,
  'zh-TW': zhTwMessages,
  'ja-JP': jaJpMessages,
  'ko-KR': koKrMessages,
  'de-DE': deDeMessages,
  'fr-FR': frFrMessages,
  'id-ID': idIdMessages,
  'it-IT': itItMessages,
  'pt-BR': ptBrMessages,
  'pt-PT': ptPtMessages,
  'vi-VN': viVnMessages,
  'ar-SA': arSaMessages,
}

let activeLocaleOverride: AppLocale | null = null
let deviceLocale: string | undefined

/**
 * Resolves any BCP-47 or script/short locale tag (e.g. `zh-Hans`, `zh_CN`,
 * `zh-Hant`, `zh-HK`, `en`, `ja`, `pt`) to a supported canonical `AppLocale`.
 */
export function matchAppLocale(raw?: string | null): AppLocale | undefined {
  if (!raw) return undefined
  const normalized = raw.trim().replaceAll('_', '-')
  if (!normalized) return undefined

  const lower = normalized.toLowerCase()
  const exact = LOCALE_BY_LOWER.get(lower)
  if (exact) return exact

  if (lower.startsWith('zh')) {
    if (
      lower.includes('hant') ||
      lower.includes('-tw') ||
      lower.includes('-hk') ||
      lower.includes('-mo')
    ) {
      return 'zh-TW'
    }
    return 'zh-CN'
  }

  if (lower === 'pt' || lower.startsWith('pt-')) {
    return lower.startsWith('pt-pt') ? 'pt-PT' : 'pt-BR'
  }

  const primary = lower.split('-')[0]
  return primary ? LOCALE_BY_PRIMARY.get(primary) : undefined
}

export function resolveAppLocale(raw?: string | null): AppLocale {
  return matchAppLocale(raw) ?? DEFAULT_APP_LOCALE
}

export function getAppLocaleMeta(code: AppLocale): AppLocaleMeta {
  return APP_LOCALES.find((item) => item.code === code) ?? APP_LOCALES[0]
}

export function detectRawDeviceLocale(): string {
  // Keep unit tests deterministic regardless of host machine OS locale.
  if (typeof process !== 'undefined' && process.env?.VITEST) {
    return DEFAULT_APP_LOCALE
  }
  try {
    return Intl.DateTimeFormat().resolvedOptions().locale || DEFAULT_APP_LOCALE
  } catch {
    return DEFAULT_APP_LOCALE
  }
}

export function getSystemAppLocale(): AppLocale {
  return resolveAppLocale((deviceLocale ??= detectRawDeviceLocale()))
}

export function refreshSystemAppLocale(): AppLocale {
  deviceLocale = detectRawDeviceLocale()
  return getSystemAppLocale()
}

/**
 * Synchronizes the module-level active locale override from `I18nProvider`
 * so non-React utilities (formatters, APIError, Alert helpers) reflect user
 * selection immediately.
 */
export function setActiveAppLocaleOverride(locale: AppLocale | null): void {
  activeLocaleOverride = locale
}

export function getAppLocale(): AppLocale {
  return activeLocaleOverride ?? getSystemAppLocale()
}

export function getActiveIntlLocale(): string {
  return getFormatLocale(activeLocaleOverride ?? (deviceLocale ??= detectRawDeviceLocale()))
}

export function t(
  key: AppMessageKey,
  vars?: Record<string, string | number>,
  locale: AppLocale = getAppLocale(),
): string {
  const table = MESSAGES[locale] ?? MESSAGES['en-US']
  let template: string = table[key] ?? MESSAGES['en-US'][key]
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      template = template.replaceAll(`{${k}}`, String(v))
    }
  }
  return template
}
