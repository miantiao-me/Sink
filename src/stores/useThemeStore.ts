import { create } from 'zustand'

import {
  type ChartPaletteId,
  DEFAULT_CHART_PALETTE_ID,
  getChartPalette,
  isChartPaletteId,
} from '#shared/config/chart-palettes'

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

const THEME_STORAGE_KEY = 'sink-theme'
const PALETTE_STORAGE_KEY = 'sink-chart-palette'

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

function readStoredPalette(): ChartPaletteId {
  if (typeof window === 'undefined') return DEFAULT_CHART_PALETTE_ID
  const stored = localStorage.getItem(PALETTE_STORAGE_KEY)
  return stored && isChartPaletteId(stored) ? stored : DEFAULT_CHART_PALETTE_ID
}

export function applyChartPaletteToDocument(
  paletteId: ChartPaletteId,
  resolved: ResolvedTheme,
): void {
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
  chartPalette: ChartPaletteId
  initTheme: () => () => void
  setTheme: (preference: ThemePreference) => void
  setChartPalette: (palette: ChartPaletteId) => void
  toggleTheme: () => void
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: 'system',
  resolved: 'light',
  chartPalette: DEFAULT_CHART_PALETTE_ID,

  initTheme() {
    const preference = readStoredPreference()
    const chartPalette = readStoredPalette()
    const resolved = applyThemeToDocument(preference)
    applyChartPaletteToDocument(chartPalette, resolved)
    set({ preference, resolved, chartPalette })

    if (typeof window === 'undefined') return () => {}

    const media = window.matchMedia('(prefers-color-scheme: dark)')
    const onChange = () => {
      if (get().preference === 'system') {
        const nextResolved = applyThemeToDocument('system')
        applyChartPaletteToDocument(get().chartPalette, nextResolved)
        set({ resolved: nextResolved })
      }
    }
    media.addEventListener('change', onChange)
    return () => media.removeEventListener('change', onChange)
  },

  setTheme(preference) {
    if (typeof window !== 'undefined') localStorage.setItem(THEME_STORAGE_KEY, preference)
    const resolved = applyThemeToDocument(preference)
    applyChartPaletteToDocument(get().chartPalette, resolved)
    set({ preference, resolved })
  },

  setChartPalette(chartPalette) {
    if (typeof window !== 'undefined') localStorage.setItem(PALETTE_STORAGE_KEY, chartPalette)
    applyChartPaletteToDocument(chartPalette, get().resolved)
    set({ chartPalette })
  },

  toggleTheme() {
    const next: ThemePreference = get().resolved === 'dark' ? 'light' : 'dark'
    get().setTheme(next)
  },
}))
