import { create } from 'zustand'

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

const THEME_STORAGE_KEY = 'sink-theme'

function getSystemTheme(): ResolvedTheme {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function readStoredPreference(): ThemePreference {
  if (typeof window === 'undefined') return 'system'
  const stored = localStorage.getItem(THEME_STORAGE_KEY)
  if (stored === 'light' || stored === 'dark' || stored === 'system') return stored
  return 'system'
}

export function applyThemeToDocument(preference: ThemePreference): ResolvedTheme {
  const resolved: ResolvedTheme = preference === 'system' ? getSystemTheme() : preference
  if (typeof document !== 'undefined') {
    document.documentElement.classList.toggle('dark', resolved === 'dark')
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', resolved === 'dark' ? '#121212' : '#ffffff')
  }
  return resolved
}

interface ThemeState {
  preference: ThemePreference
  resolved: ResolvedTheme
  initTheme: () => () => void
  setTheme: (preference: ThemePreference) => void
  toggleTheme: () => void
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: 'system',
  resolved: 'light',

  initTheme() {
    const preference = readStoredPreference()
    const resolved = applyThemeToDocument(preference)
    set({ preference, resolved })

    if (typeof window === 'undefined') return () => {}

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (get().preference === 'system') {
        const nextResolved = applyThemeToDocument('system')
        set({ resolved: nextResolved })
      }
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  },

  setTheme(preference) {
    if (typeof window !== 'undefined') localStorage.setItem(THEME_STORAGE_KEY, preference)
    const resolved = applyThemeToDocument(preference)
    set({ preference, resolved })
  },

  toggleTheme() {
    const next: ThemePreference = get().resolved === 'dark' ? 'light' : 'dark'
    get().setTheme(next)
  },
}))
