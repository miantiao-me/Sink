import { create } from 'zustand'

import { exclusionKeys } from '#shared/schemas/analytics'
import type {
  AnalysisDimensions,
  RealtimeQueryState,
  DashboardSlugFilters,
  RealtimeWindow,
} from '@/lib/dashboard-query'
import { computeRealtimeRange } from '@/lib/time'

export interface RealtimeCityPulse {
  id: string
  city: string
  country: string
  coordinates: [number, number]
  count: number
}

interface RealtimeState {
  timeName: RealtimeWindow
  timeRange: { startAt: number; endAt: number }
  filters: DashboardSlugFilters & AnalysisDimensions
  isPaused: boolean
  pulses: Record<string, RealtimeCityPulse>
  selectPreset: (window: RealtimeWindow) => void
  refreshTimeRange: () => void
  updateFilter: (key: keyof DashboardSlugFilters, value: string | undefined) => void
  setPaused: (paused: boolean) => void
  togglePaused: () => void
  recordPulse: (city: string, country: string, longitude: number, latitude: number) => void
  syncFromQuery: (state: RealtimeQueryState) => void
}

const [initialStart, initialEnd] = computeRealtimeRange('last-1h')

export const useRealtimeStore = create<RealtimeState>((set, get) => ({
  timeName: 'last-1h',
  timeRange: { startAt: initialStart, endAt: initialEnd },
  filters: {},
  isPaused: false,
  pulses: {},

  selectPreset(window) {
    const [startAt, endAt] = computeRealtimeRange(window)
    set({
      timeName: window,
      timeRange: { startAt, endAt },
      pulses: {},
    })
  },

  refreshTimeRange() {
    const [startAt, endAt] = computeRealtimeRange(get().timeName)
    set({ timeRange: { startAt, endAt } })
  },

  updateFilter(key, value) {
    set((state) => {
      const next = { ...state.filters }
      if (!value) delete next[key]
      else {
        delete next[exclusionKeys[key]]
        next[key] = value
      }
      return { filters: next, pulses: {} }
    })
  },

  setPaused: (isPaused) => set({ isPaused }),
  togglePaused: () => set((state) => ({ isPaused: !state.isPaused })),

  recordPulse(city, country, longitude, latitude) {
    if (
      !Number.isFinite(longitude) ||
      !Number.isFinite(latitude) ||
      (longitude === 0 && latitude === 0)
    )
      return
    const id = `${longitude.toFixed(2)},${latitude.toFixed(2)}`
    set((state) => {
      const existing = state.pulses[id]
      const nextPulses: Record<string, RealtimeCityPulse> = {
        ...state.pulses,
        [id]: {
          id,
          city: city || country || id,
          country,
          coordinates: [longitude, latitude],
          count: (existing?.count ?? 0) + 1,
        },
      }
      // Keep the active marker set bounded for smooth SVG/Canvas animation.
      const keys = Object.keys(nextPulses)
      if (keys.length > 60) {
        for (const oldKey of keys.slice(0, keys.length - 60)) delete nextPulses[oldKey]
      }
      return { pulses: nextPulses }
    })
  },

  syncFromQuery(next) {
    const [startAt, endAt] = computeRealtimeRange(next.window)
    const filters: DashboardSlugFilters = {}
    if (next.slugs.length) filters.slug = next.slugs.join(',')
    if (next.domain) filters.domain = next.domain
    set({
      timeName: next.window,
      timeRange: { startAt, endAt },
      filters: { ...filters, ...next.dimensions },
      pulses: {},
    })
  },
}))
