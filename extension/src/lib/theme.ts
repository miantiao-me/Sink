import { useEffect, useState } from 'react'

import {
  type ChartPaletteId,
  DEFAULT_CHART_PALETTE_ID,
  getChartPalette,
  isChartPaletteId,
} from '#shared/config/chart-palettes'

import type { ThemePreference } from './storage'

const THEME_CACHE_KEY = 'sink-ext-theme'
const PALETTE_CACHE_KEY = 'sink-ext-chart-palette'

function readCachedTheme(): ThemePreference {
  try {
    const raw = window.localStorage.getItem(THEME_CACHE_KEY)
    if (raw === 'light' || raw === 'dark' || raw === 'system') return raw
  } catch {
    // Ignore restricted localStorage access.
  }
  return 'system'
}

function readCachedPalette(): ChartPaletteId {
  try {
    const raw = window.localStorage.getItem(PALETTE_CACHE_KEY)
    if (raw && isChartPaletteId(raw)) return raw
  } catch {
    // Ignore restricted localStorage access.
  }
  return DEFAULT_CHART_PALETTE_ID
}

function writeCachedTheme(theme: ThemePreference): void {
  try {
    const current = window.localStorage.getItem(THEME_CACHE_KEY)
    if (theme === 'system') {
      if (current !== null) window.localStorage.removeItem(THEME_CACHE_KEY)
    } else if (current !== theme) {
      window.localStorage.setItem(THEME_CACHE_KEY, theme)
    }
  } catch {
    // Ignore restricted localStorage access.
  }
}

function writeCachedPalette(palette: ChartPaletteId): void {
  try {
    if (window.localStorage.getItem(PALETTE_CACHE_KEY) !== palette) {
      window.localStorage.setItem(PALETTE_CACHE_KEY, palette)
    }
  } catch {
    // Ignore restricted localStorage access.
  }
}

function getSystemColorScheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light'
  return window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

function applyChartPaletteToDocument(paletteId: ChartPaletteId, resolved: 'light' | 'dark'): void {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  const palette = getChartPalette(paletteId)
  const colors = resolved === 'dark' ? palette.dark : palette.light

  root.style.setProperty('--chart-1', colors.chart1)
  root.style.setProperty('--chart-2', colors.chart2)
  root.style.setProperty('--chart-3', colors.chart3)
  root.style.setProperty('--chart-4', colors.chart4)
  root.style.setProperty('--chart-5', colors.chart5)
  root.style.setProperty('--chart-positive', colors.positive)
  root.style.setProperty('--chart-negative', colors.negative)
  writeCachedPalette(paletteId)
}

function applyThemeToDocument(
  theme: ThemePreference,
  paletteId: ChartPaletteId = readCachedPalette(),
): 'light' | 'dark' {
  const resolved = theme === 'system' ? getSystemColorScheme() : theme
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]')
  if (meta) {
    meta.content = theme === 'system' ? 'light dark' : theme
  }
  document.documentElement.classList.toggle('dark', resolved === 'dark')
  writeCachedTheme(theme)
  applyChartPaletteToDocument(paletteId, resolved)
  return resolved
}

/**
 * Applies the cached theme synchronously before first React paint so extension
 * pages do not flash the wrong color scheme without needing inline scripts (MV3 CSP).
 */
export function initThemeEarly(): void {
  applyThemeToDocument(readCachedTheme(), readCachedPalette())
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

export function useThemeSync(
  preference: ThemePreference,
  palette: ChartPaletteId = DEFAULT_CHART_PALETTE_ID,
): 'light' | 'dark' {
  const systemTheme = useSystemColorScheme()
  const resolvedTheme = preference === 'system' ? systemTheme : preference

  useEffect(() => {
    applyThemeToDocument(preference, palette)
  }, [preference, palette, systemTheme])

  return resolvedTheme
}
