import { pick } from 'es-toolkit'
import { create } from 'zustand'

import type { UnixRange } from '#shared/utils/analytics-range'
import {
  type AnalysisDatePreset,
  type AnalysisDimensions,
  type AnalysisQueryState,
  type AnalysisView,
  type DashboardSlugFilters,
  type HeatmapMetric,
  isUtmDimension,
} from '@/lib/dashboard-query'
import { computeDateRange } from '@/lib/time'

export type AnalysisFilters = DashboardSlugFilters & AnalysisDimensions

interface AnalysisState {
  datePreset: AnalysisDatePreset | null
  dateRange: UnixRange
  filters: AnalysisFilters
  viewMode: AnalysisView
  heatmapMetric: HeatmapMetric
  selectPreset: (preset: AnalysisDatePreset) => void
  setCustomDateRange: (startAt: number, endAt: number) => void
  updateFilter: (key: keyof AnalysisFilters, value: string | undefined) => void
  clearAllDimensionFilters: () => void
  setViewMode: (view: AnalysisView) => void
  setHeatmapMetric: (metric: HeatmapMetric) => void
  syncFromQuery: (state: AnalysisQueryState) => void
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
      if (value === undefined || (!value && !isUtmDimension(key))) delete next[key]
      else next[key] = value
      return { filters: next }
    })
  },

  clearAllDimensionFilters() {
    set((state) => ({ filters: pick(state.filters, ['slug', 'domain']) }))
  },

  setViewMode: (viewMode) => set({ viewMode }),
  setHeatmapMetric: (heatmapMetric) => set({ heatmapMetric }),

  syncFromQuery(next) {
    const [startAt, endAt] = next.dateRange ?? computeDateRange(next.datePreset ?? 'last-7d')
    const filters: AnalysisFilters = {
      ...(next.slugs.length ? { slug: next.slugs.join(',') } : {}),
      ...(next.domain ? { domain: next.domain } : {}),
      ...next.dimensions,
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
