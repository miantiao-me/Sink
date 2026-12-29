import { invert } from 'es-toolkit'
import { create } from 'zustand'

import { exclusionKeys, type MetricField } from '#shared/schemas/analytics'
import type { UnixRange } from '#shared/utils/analytics-range'
import { serializeMetricValues } from '#shared/utils/metric-values'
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

const oppositeFilters: Partial<Record<keyof AnalysisFilters, keyof AnalysisFilters>> = {
  ...exclusionKeys,
  ...invert(exclusionKeys),
}

interface AnalysisState {
  datePreset: AnalysisDatePreset | null
  dateRange: UnixRange
  filters: AnalysisFilters
  viewMode: AnalysisView
  heatmapMetric: HeatmapMetric
  selectPreset: (preset: AnalysisDatePreset) => void
  setCustomDateRange: (startAt: number, endAt: number) => void
  selectMetric: (type: MetricField, name: string, exclude?: boolean) => void
  updateFilter: (key: keyof AnalysisFilters, value: string | undefined) => void

  setViewMode: (view: AnalysisView) => void
  setHeatmapMetric: (metric: HeatmapMetric) => void
  syncFromQuery: (state: AnalysisQueryState) => void
}

const [initialStart, initialEnd] = computeDateRange('last-7d')

export const useAnalysisStore = create<AnalysisState>((set, get) => ({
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

  selectMetric(type, name, exclude = false) {
    get().updateFilter(exclude ? exclusionKeys[type] : type, serializeMetricValues(type, [name]))
  },

  updateFilter(key, value) {
    set((state) => {
      const next = { ...state.filters }
      if (value === undefined || (!value && !isUtmDimension(key))) delete next[key]
      else {
        const opposite = oppositeFilters[key]
        if (opposite) delete next[opposite]
        next[key] = value
      }
      return { filters: next }
    })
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
