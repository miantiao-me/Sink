import { useEffect, useState } from 'react'

import { preferencesStorage, type ThemePreference } from './storage'

const THEME_CACHE_KEY = 'sink-ext-theme'

function readCachedTheme(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(THEME_CACHE_KEY)
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  } catch {
    // Ignore restricted localStorage access.
  }
  return 'system'
}

function writeCachedTheme(theme: ThemePreference): void {
  try {
    if (theme === 'system') window.localStorage.removeItem(THEME_CACHE_KEY)
    else window.localStorage.setItem(THEME_CACHE_KEY, theme)
  } catch {
    // Ignore restricted localStorage access.
  }
}

export function getSystemColorScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

export function applyThemeToDocument(theme: ThemePreference): 'light' | 'dark' {
  const resolved = theme === 'system' ? getSystemColorScheme() : theme
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
  if (meta) {
    meta.content = theme === 'system' ? 'light dark' : theme
  }
  document.documentElement.classList.toggle('dark', resolved === 'dark')
  writeCachedTheme(theme)
  return resolved
}

/**
 * Applies the cached theme synchronously before first React paint so extension
 * pages do not flash the wrong color scheme without needing inline scripts (MV3 CSP).
 */
export function initThemeEarly(): void {
  applyThemeToDocument(readCachedTheme())
}

export function useSystemColorScheme(): 'light' | 'dark' {
  const [systemTheme, setSystemTheme] = useState<'light' | 'dark'>(getSystemColorScheme)

  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => setSystemTheme(media.matches ? 'dark' : 'light')
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  }, [])

  return systemTheme
}

export function useThemeSync(preference: ThemePreference): 'light' | 'dark' {
  const systemTheme = useSystemColorScheme()
  const resolvedTheme = preference === 'system' ? systemTheme : preference

  useEffect(() => {
    applyThemeToDocument(preference)
  }, [preference, systemTheme])

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === THEME_CACHE_KEY) applyThemeToDocument(readCachedTheme())
    }
    window.addEventListener('storage', onStorage)
    const unwatch = preferencesStorage.watch((next) => {
      if (next?.theme) applyThemeToDocument(next.theme)
    })
    return () => {
      window.removeEventListener('storage', onStorage)
      unwatch()
    }
  }, [])

  return resolvedTheme
}
