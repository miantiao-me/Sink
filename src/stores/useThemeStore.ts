import { create } from 'zustand'

import {
  type ChartPaletteId,
  DEFAULT_CHART_PALETTE_ID,
  getChartPalette,
  isChartPaletteId,
} from '#shared/config/chart-palettes'
import { SHADER_REVEAL_EFFECTS } from '@/components/charts/shader-reveal/effects'

export const CHART_EFFECTS = ['off', ...SHADER_REVEAL_EFFECTS] as const
type ChartEffectId = (typeof CHART_EFFECTS)[number]

export type ThemePreference = 'light' | 'dark' | 'system'
export type ResolvedTheme = 'light' | 'dark'

const THEME_STORAGE_KEY = 'sink-theme'
const EFFECT_STORAGE_KEY = 'sink-chart-effect'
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

function applyChartPaletteToDocument(paletteId: ChartPaletteId, resolved: ResolvedTheme): void {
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

function applyThemeToDocument(preference: ThemePreference): ResolvedTheme {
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
  chartEffect: ChartEffectId
  setChartEffect: (effect: ChartEffectId) => void
  chartPalette: ChartPaletteId
  initTheme: () => () => void
  setTheme: (preference: ThemePreference) => void
  setChartPalette: (palette: ChartPaletteId) => void
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  preference: 'system',
  resolved: 'light',
  chartEffect: 'off',
  chartPalette: DEFAULT_CHART_PALETTE_ID,

  initTheme() {
    const preference = readStoredPreference()
    const chartPalette = readStoredPalette()
    const resolved = applyThemeToDocument(preference)
    applyChartPaletteToDocument(chartPalette, resolved)
    const stored = typeof window === 'undefined' ? null : localStorage.getItem(EFFECT_STORAGE_KEY)
    const chartEffect = CHART_EFFECTS.find((id) => id === stored) ?? 'off'
    set({ preference, resolved, chartPalette, chartEffect })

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

  setChartEffect(chartEffect) {
    if (chartEffect === get().chartEffect) return
    localStorage.setItem(EFFECT_STORAGE_KEY, chartEffect)
    set({ chartEffect })
  },

  setChartPalette(chartPalette) {
    if (typeof window !== 'undefined') localStorage.setItem(PALETTE_STORAGE_KEY, chartPalette)
    applyChartPaletteToDocument(chartPalette, get().resolved)
    set({ chartPalette })
  },
}))
