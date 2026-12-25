import * as SecureStore from 'expo-secure-store'
import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { AppState } from 'react-native'

import {
  type AppLocale,
  type AppMessageKey,
  type LocalePreference,
  matchAppLocale,
  refreshSystemAppLocale,
  setActiveAppLocaleOverride,
  t as translate,
} from './index'

const LOCALE_PREF_KEY = 'sink.pref.locale'

interface I18nContextValue {
  preference: LocalePreference
  locale: AppLocale
  systemLocale: AppLocale
  setPreference: (next: LocalePreference) => void
  t: (key: AppMessageKey, vars?: Record<string, string | number>) => string
}

const I18nContext = createContext<I18nContextValue | null>(null)

function parseSavedPreference(raw: string | null): LocalePreference {
  if (!raw || raw === 'auto') return 'auto'
  return matchAppLocale(raw) ?? 'auto'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [preference, setPreferenceState] = useState<LocalePreference>('auto')
  const [systemLocale, setSystemLocale] = useState<AppLocale>(refreshSystemAppLocale)
  const preferenceRef = useRef<LocalePreference>(preference)

  useEffect(() => {
    let active = true
    SecureStore.getItemAsync(LOCALE_PREF_KEY)
      .then((saved) => {
        if (!active) return
        const parsed = parseSavedPreference(saved)
        preferenceRef.current = parsed
        setActiveAppLocaleOverride(parsed === 'auto' ? null : parsed)
        setPreferenceState(parsed)
      })
      .catch(() => {
        // Non-critical preference; keep system default.
      })
    return () => {
      active = false
    }
  }, [])

  // Re-detect system language when returning from OS settings.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        setSystemLocale(refreshSystemAppLocale())
      }
    })
    return () => sub.remove()
  }, [])

  const setPreference = useCallback((next: LocalePreference) => {
    if (preferenceRef.current === next) return
    preferenceRef.current = next
    setActiveAppLocaleOverride(next === 'auto' ? null : next)
    setPreferenceState(next)
    SecureStore.setItemAsync(LOCALE_PREF_KEY, next).catch(() => {})
  }, [])

  const locale: AppLocale = preference === 'auto' ? systemLocale : preference

  const value = useMemo<I18nContextValue>(
    () => ({
      preference,
      locale,
      systemLocale,
      setPreference,
      t: (key, vars) => translate(key, vars, locale),
    }),
    [locale, preference, setPreference, systemLocale],
  )

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext)
  if (!ctx) {
    throw new Error('useI18n must be used inside <I18nProvider>')
  }
  return ctx
}
