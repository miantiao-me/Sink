import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import localeConfig from '../../i18n/config.json'

export const LOCALE_COOKIE_KEY = 'sink_i18n_redirected'
export const DEFAULT_LOCALE = 'en-US'
export const SUPPORTED_LOCALES = [...localeConfig.locales].sort((a, b) =>
  a.code.localeCompare(b.code),
)
const SUPPORTED_CODES = new Set(SUPPORTED_LOCALES.map((item) => item.code))
const RTL_CODES = new Set(
  SUPPORTED_LOCALES.filter((item) => 'dir' in item && item.dir === 'rtl').map((item) => item.code),
)

export type LocaleDirection = 'ltr' | 'rtl'

export function getLocaleDirection(code?: string | null): LocaleDirection {
  return code && RTL_CODES.has(code) ? 'rtl' : 'ltr'
}

// Arabic-Indic digits are not drawn by NumberFlow and mix with the Latin digits used elsewhere in the UI.
export function getFormatLocale(code?: string): string | undefined {
  return code && getLocaleDirection(code) === 'rtl' && code.startsWith('ar')
    ? `${code}-u-nu-latn`
    : code
}

export function applyDocumentLocale(code: string): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = code
  document.documentElement.dir = getLocaleDirection(code)
}

// Eagerly bundle en-US so prerendered SSR HTML and first paint never flash raw keys.
const enModules = import.meta.glob<Record<string, unknown>>('../../i18n/locales/en-US/*.json', {
  eager: true,
  import: 'default',
})

// Lazily load non-English locales on demand to keep initial JS small.
const allLocaleModules = import.meta.glob<Record<string, unknown>>(
  ['../../i18n/locales/*/*.json', '!../../i18n/locales/en-US/*.json'],
  { import: 'default' },
)

function mergeNamespaceModules(
  entries: Iterable<Record<string, unknown>>,
): Record<string, unknown> {
  const merged: Record<string, unknown> = {}
  for (const mod of entries) Object.assign(merged, mod)
  return merged
}

const loadedLocales = new Set<string>([DEFAULT_LOCALE])

function matchSupportedLocale(candidate?: string | null): string | undefined {
  if (!candidate) return undefined
  const normalized = candidate.trim().replaceAll('_', '-')
  if (SUPPORTED_CODES.has(normalized)) return normalized
  const lower = normalized.toLowerCase()
  const exactInsensitive = SUPPORTED_LOCALES.find((l) => l.code.toLowerCase() === lower)
  if (exactInsensitive) return exactInsensitive.code
  if (lower.startsWith('zh-hant') || lower.startsWith('zh-tw') || lower.startsWith('zh-hk'))
    return 'zh-TW'
  if (lower.startsWith('zh')) return 'zh-CN'
  const prefix = lower.split('-')[0]
  return SUPPORTED_LOCALES.find((l) => l.code.toLowerCase().startsWith(`${prefix}-`))?.code
}

function readLocaleCookie(): string | undefined {
  if (typeof document === 'undefined') return undefined
  const match = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${LOCALE_COOKIE_KEY}=`))
  return match ? decodeURIComponent(match.slice(LOCALE_COOKIE_KEY.length + 1)) : undefined
}

export function writeLocaleCookie(code: string): void {
  if (typeof document === 'undefined') return
  document.cookie = `${LOCALE_COOKIE_KEY}=${encodeURIComponent(code)}; path=/; max-age=31536000; SameSite=Lax`
}

export function detectInitialLocale(): string {
  if (typeof window === 'undefined') return DEFAULT_LOCALE
  const fromCookie = matchSupportedLocale(readLocaleCookie())
  if (fromCookie) return fromCookie
  for (const lang of navigator.languages ?? [navigator.language]) {
    const matched = matchSupportedLocale(lang)
    if (matched) return matched
  }
  return DEFAULT_LOCALE
}

export async function ensureLocaleLoaded(code: string): Promise<string> {
  const target = matchSupportedLocale(code) ?? DEFAULT_LOCALE
  if (loadedLocales.has(target)) return target

  const prefix = `../../i18n/locales/${target}/`
  const loaders = Object.entries(allLocaleModules)
    .filter(([path]) => path.startsWith(prefix))
    .map(([, load]) => load())

  const loaded = await Promise.all(loaders)
  const bundle = mergeNamespaceModules(loaded)
  i18n.addResourceBundle(target, 'translation', bundle, true, true)
  loadedLocales.add(target)
  return target
}

export async function setAppLocale(code: string): Promise<void> {
  const target = await ensureLocaleLoaded(code)
  await i18n.changeLanguage(target)
  writeLocaleCookie(target)
  applyDocumentLocale(target)
}

if (!i18n.isInitialized) {
  void i18n.use(initReactI18next).init({
    resources: {
      [DEFAULT_LOCALE]: {
        translation: mergeNamespaceModules(Object.values(enModules)),
      },
    },
    lng: DEFAULT_LOCALE,
    fallbackLng: DEFAULT_LOCALE,
    interpolation: {
      escapeValue: false,
      // Reuse existing single-brace `{count}` placeholders across all locale packs.
      prefix: '{',
      suffix: '}',
    },
    returnNull: false,
  })
}

export { i18n }
