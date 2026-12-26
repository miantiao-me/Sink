/**
 * Canonical 13-locale registry shared across Web, Server redirect pages,
 * and Browser Extension (and mirrored/checked against Mobile App).
 */

export const SUPPORTED_LOCALES = [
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

export type LocaleMeta = (typeof SUPPORTED_LOCALES)[number]
export type LocaleCode = LocaleMeta['code']

export const DEFAULT_LOCALE: LocaleCode = 'en-US'

const LOCALE_BY_LOWER = new Map<string, LocaleCode>(
  SUPPORTED_LOCALES.map((item) => [item.code.toLowerCase(), item.code]),
)

const LOCALE_BY_PRIMARY = new Map<string, LocaleCode>()
for (const item of SUPPORTED_LOCALES) {
  const primary = item.code.toLowerCase().split('-')[0]
  if (primary && !LOCALE_BY_PRIMARY.has(primary)) {
    LOCALE_BY_PRIMARY.set(primary, item.code)
  }
}

/**
 * Resolves any BCP-47 or script/short locale tag (e.g. `zh-Hans`, `zh_CN`,
 * `zh-Hant`, `zh-HK`, `en`, `ja`, `pt`) to a supported canonical `LocaleCode`.
 */
export function matchSupportedLocale(candidate?: string | null): LocaleCode | undefined {
  if (!candidate) return undefined
  const normalized = candidate.trim().replaceAll('_', '-')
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

export function getLocaleMeta(code: LocaleCode): LocaleMeta {
  return SUPPORTED_LOCALES.find((item) => item.code === code) ?? SUPPORTED_LOCALES[0]
}

export function getLocaleName(code: LocaleCode): string {
  return getLocaleMeta(code).name
}

export function getLocaleLabelWithFlag(code: LocaleCode): string {
  const meta = getLocaleMeta(code)
  return `${meta.emoji} ${meta.name}`
}

export type LocaleDirection = 'ltr' | 'rtl'

const ARABIC_TAG = /^ar(-|$)/i

export function getLocaleDirection(code?: string | null): LocaleDirection {
  return code && ARABIC_TAG.test(code) ? 'rtl' : 'ltr'
}

/**
 * Arabic formats with Latin digits and the Gregorian calendar: NumberFlow cannot draw
 * Arabic-Indic digits, and some runtimes default `ar-SA` to the Hijri calendar.
 */
export function getFormatLocale(code: string): string
export function getFormatLocale(code?: string): string | undefined
export function getFormatLocale(code?: string): string | undefined {
  return code && ARABIC_TAG.test(code) && !code.includes('-u-')
    ? `${code}-u-ca-gregory-nu-latn`
    : code
}
