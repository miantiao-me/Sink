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
import { Appearance, useColorScheme } from 'react-native'

import {
  BKLIT_PALETTES,
  buildChartTheme,
  DARK_SURFACE,
  LIGHT_SURFACE,
  type AppearanceMode,
  type BklitSurfaceTokens,
  type ChartPaletteId,
  type ResolvedColorScheme,
} from './tokens'

const APPEARANCE_KEY = 'sink.pref.appearance'
const PALETTE_KEY = 'sink.pref.palette'

interface AppThemeContextValue {
  appearance: AppearanceMode
  scheme: ResolvedColorScheme
  isDark: boolean
  paletteId: ChartPaletteId
  colors: BklitSurfaceTokens
  chartTheme: ReturnType<typeof buildChartTheme>
  setAppearance: (mode: AppearanceMode) => void
  setPaletteId: (id: ChartPaletteId) => void
}

const AppThemeContext = createContext<AppThemeContextValue | null>(null)

function isAppearanceMode(v: string | null): v is AppearanceMode {
  return v === 'system' || v === 'light' || v === 'dark'
}

function isPaletteId(v: string | null): v is ChartPaletteId {
  return Boolean(v && BKLIT_PALETTES.some((p) => p.id === v))
}

export function AppThemeProvider({ children }: { children: ReactNode }) {
  const systemScheme = useColorScheme()
  const [appearance, setAppearanceState] = useState<AppearanceMode>('system')
  const [paletteId, setPaletteState] = useState<ChartPaletteId>('primary')
  const appearanceRef = useRef<AppearanceMode>(appearance)
  const paletteRef = useRef<ChartPaletteId>(paletteId)

  useEffect(() => {
    let active = true
    void (async () => {
      try {
        const [savedAppearance, savedPalette] = await Promise.all([
          SecureStore.getItemAsync(APPEARANCE_KEY),
          SecureStore.getItemAsync(PALETTE_KEY),
        ])
        if (!active) return
        if (isAppearanceMode(savedAppearance)) {
          appearanceRef.current = savedAppearance
          setAppearanceState(savedAppearance)
          Appearance.setColorScheme(savedAppearance === 'system' ? 'unspecified' : savedAppearance)
        }
        if (isPaletteId(savedPalette)) {
          paletteRef.current = savedPalette
          setPaletteState(savedPalette)
        }
      } catch {
        // Preferences are non-critical; fall back to defaults.
      }
    })()
    return () => {
      active = false
    }
  }, [])

  const setAppearance = useCallback((mode: AppearanceMode) => {
    if (appearanceRef.current === mode) return
    appearanceRef.current = mode
    setAppearanceState(mode)
    // Sync RN Appearance so Bklit Skia charts reading useColorScheme() stay aligned.
    Appearance.setColorScheme(mode === 'system' ? 'unspecified' : mode)
    SecureStore.setItemAsync(APPEARANCE_KEY, mode).catch(() => {})
  }, [])

  const setPaletteId = useCallback((id: ChartPaletteId) => {
    if (paletteRef.current === id) return
    paletteRef.current = id
    setPaletteState(id)
    SecureStore.setItemAsync(PALETTE_KEY, id).catch(() => {})
  }, [])

  const scheme: ResolvedColorScheme =
    appearance === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : appearance

  const value = useMemo<AppThemeContextValue>(() => {
    const colors = scheme === 'dark' ? DARK_SURFACE : LIGHT_SURFACE
    const chartTheme = buildChartTheme(scheme, paletteId)
    return {
      appearance,
      scheme,
      isDark: scheme === 'dark',
      paletteId,
      colors,
      chartTheme,
      setAppearance,
      setPaletteId,
    }
  }, [appearance, paletteId, scheme, setAppearance, setPaletteId])

  return <AppThemeContext.Provider value={value}>{children}</AppThemeContext.Provider>
}

export function useAppTheme(): AppThemeContextValue {
  const ctx = useContext(AppThemeContext)
  if (!ctx) {
    throw new Error('useAppTheme must be used inside <AppThemeProvider>')
  }
  return ctx
}
