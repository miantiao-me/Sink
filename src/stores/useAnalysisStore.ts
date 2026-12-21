import { create } from 'zustand'

import type {
  AnalysisDatePreset,
  AnalysisView,
  DashboardSlugFilters,
  HeatmapMetric,
} from '@/lib/dashboard-query'
import { computeDateRange } from '@/lib/time'

export const ANALYSIS_DIMENSION_FILTER_KEYS = [
  'country',
  'region',
  'city',
  'referer',
  'utm_source',
  'utm_campaign',
  'language',
  'timezone',
  'device',
  'deviceType',
  'os',
  'browser',
  'browserType',
] as const

export type AnalysisDimensionFilterKey = (typeof ANALYSIS_DIMENSION_FILTER_KEYS)[number]

export interface AnalysisFilters
  extends DashboardSlugFilters, Partial<Record<AnalysisDimensionFilterKey, string>> {}

interface AnalysisState {
  datePreset: AnalysisDatePreset | null
  dateRange: { startAt: number; endAt: number }
  filters: AnalysisFilters
  viewMode: AnalysisView
  heatmapMetric: HeatmapMetric
  selectPreset: (preset: AnalysisDatePreset) => void
  setCustomDateRange: (startAt: number, endAt: number) => void
  updateFilter: (key: keyof AnalysisFilters, value: string | undefined) => void
  clearDimensionFilter: (key: AnalysisDimensionFilterKey) => void
  clearAllDimensionFilters: () => void
  clearUtmFilter: (key: 'utm_source' | 'utm_campaign') => void
  setViewMode: (view: AnalysisView) => void
  setHeatmapMetric: (metric: HeatmapMetric) => void
  syncFromQuery: (state: {
    datePreset: AnalysisDatePreset | null
    dateRange?: [number, number]
    slugs: string[]
    domain?: string
    dimensions: Partial<Record<AnalysisDimensionFilterKey, string>>
    view: AnalysisView
    metric: HeatmapMetric
  }) => void
}

const [initialStart, initialEnd] = computeDateRange('last-7d')

export const useAnalysisStore = create<AnalysisState>((set) => ({
  datePreset: 'last-7d',
  dateRange: { startAt: initialStart, endAt: initialEnd },
  filters: {},
  viewMode: 'trend',
  heatmapMetric: 'visits',

  selectPreset(preset) {
    const [startAt, endAt] = computeDateRange(preset)
    set({
      datePreset: preset,
      dateRange: { startAt, endAt },
    })
  },

  setCustomDateRange(startAt, endAt) {
    set({
      datePreset: null,
      dateRange: { startAt, endAt },
    })
  },

  updateFilter(key, value) {
    set((state) => {
      const next = { ...state.filters }
      const allowsEmpty = key === 'utm_source' || key === 'utm_campaign'
      if (value === undefined || (!allowsEmpty && !value)) delete next[key]
      else next[key] = value
      return { filters: next }
    })
  },

  clearDimensionFilter(key) {
    set((state) => {
      const next = { ...state.filters }
      delete next[key]
      return { filters: next }
    })
  },

  clearAllDimensionFilters() {
    set((state) => {
      const next: AnalysisFilters = {}
      if (state.filters.slug) next.slug = state.filters.slug
      if (state.filters.domain) next.domain = state.filters.domain
      return { filters: next }
    })
  },

  clearUtmFilter(key) {
    set((state) => {
      const next = { ...state.filters }
      delete next[key]
      return { filters: next }
    })
  },

  setViewMode: (viewMode) => set({ viewMode }),
  setHeatmapMetric: (heatmapMetric) => set({ heatmapMetric }),

  syncFromQuery(next) {
    const [startAt, endAt] = next.dateRange ?? computeDateRange(next.datePreset ?? 'last-7d')
    const filters: AnalysisFilters = {}
    if (next.slugs.length) filters.slug = next.slugs.join(',')
    if (next.domain) filters.domain = next.domain
    for (const key of ANALYSIS_DIMENSION_FILTER_KEYS) {
      const val = next.dimensions[key]
      if (val !== undefined) filters[key] = val
    }

    set({
      datePreset: next.datePreset,
      dateRange: { startAt, endAt },
      filters,
      viewMode: next.view,
      heatmapMetric: next.metric,
    })
  },
}))
