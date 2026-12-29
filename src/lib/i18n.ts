import i18n from 'i18next'
import { initReactI18next } from 'react-i18next'

import {
  DEFAULT_LOCALE,
  getFormatLocale,
  getLocaleDirection,
  type LocaleCode,
  matchSupportedLocale,
  SUPPORTED_LOCALES,
} from '#shared/config/locales'

export {
  DEFAULT_LOCALE,
  getFormatLocale,
  getLocaleDirection,
  matchSupportedLocale,
  SUPPORTED_LOCALES,
}
export type { LocaleCode }

export const LOCALE_COOKIE_KEY = 'sink_i18n_redirected'

// Eagerly bundle English so prerendered SSR HTML and first paint never flash raw keys.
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

const localeLoads = new Map<LocaleCode, Promise<LocaleCode>>()

function readLocaleCookie(): string | undefined {
  if (typeof document === 'undefined') return undefined
  const match = document.cookie
    .split('; ')
    .find((entry) => entry.startsWith(`${LOCALE_COOKIE_KEY}=`))
  if (!match) return undefined

  try {
    return decodeURIComponent(match.slice(LOCALE_COOKIE_KEY.length + 1))
  } catch {
    return undefined
  }
}

export function writeLocaleCookie(code: LocaleCode): void {
  if (typeof document === 'undefined') return
  document.cookie = `${LOCALE_COOKIE_KEY}=${encodeURIComponent(code)}; path=/; max-age=31536000; SameSite=Lax`
}

export function detectInitialLocale(): LocaleCode {
  if (typeof window === 'undefined') return DEFAULT_LOCALE
  const fromCookie = matchSupportedLocale(readLocaleCookie())
  if (fromCookie) return fromCookie
  for (const lang of navigator.languages ?? [navigator.language]) {
    const matched = matchSupportedLocale(lang)
    if (matched) return matched
  }
  return DEFAULT_LOCALE
}

export function ensureLocaleLoaded(code: string): Promise<LocaleCode> {
  const target = matchSupportedLocale(code) ?? DEFAULT_LOCALE
  if (target === DEFAULT_LOCALE) return Promise.resolve(target)
  const existing = localeLoads.get(target)
  if (existing) return existing

  const prefix = `../../i18n/locales/${target}/`
  const loaders = Object.entries(allLocaleModules)
    .filter(([path]) => path.startsWith(prefix))
    .map(([, load]) => load())

  const loading = Promise.all(loaders)
    .then((loaded) => {
      i18n.addResourceBundle(target, 'translation', mergeNamespaceModules(loaded), true, true)
      return target
    })
    .catch((error: unknown) => {
      localeLoads.delete(target)
      throw error
    })
  localeLoads.set(target, loading)
  return loading
}

function applyDocumentLocale(code: LocaleCode): void {
  if (typeof document === 'undefined') return
  document.documentElement.lang = code
  document.documentElement.dir = getLocaleDirection(code)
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

// Start downloads while the prerendered English document is still hydrating.
if (typeof window !== 'undefined') void ensureLocaleLoaded(detectInitialLocale()).catch(() => {})

export { i18n }
