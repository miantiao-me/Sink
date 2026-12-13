import type { AnalysisQueryState, AnalysisView, DashboardSlugFilters, HeatmapMetric } from '@/utils/dashboard-query'
import { ref } from 'vue'
import { defineStore, useI18n } from '#imports'
import { toDashboardFilters } from '@/utils/dashboard-query'
import { computeDateRange } from '@/utils/time'

export const useDashboardAnalysisStore = defineStore('dashboard-analysis', () => {
  const { locale } = useI18n()
  const dateRange = ref({ startAt: 0, endAt: 0 })
  const datePreset = ref<AnalysisQueryState['datePreset']>('last-7d')
  const filters = ref<DashboardSlugFilters & Pick<AnalysisQueryState, 'utm_source' | 'utm_campaign'>>({})
  const viewMode = ref<AnalysisView>('trend')
  const heatmapMetric = ref<HeatmapMetric>('visits')

  function updateDateRange(range: [number, number]) {
    dateRange.value = { startAt: range[0], endAt: range[1] }
  }

  function selectPreset(name: NonNullable<AnalysisQueryState['datePreset']>) {
    datePreset.value = name
    updateDateRange(computeDateRange(name, locale.value))
  }

  function selectCustomRange(range: [number, number]) {
    datePreset.value = null
    updateDateRange(range)
  }

  function updateFilter(type: string, value: string) {
    if (type === 'utm_source' || type === 'utm_campaign') {
      filters.value = { ...filters.value, [type]: value }
      return
    }
    const { slug, domain, ...utm } = filters.value
    if (type === 'slug')
      filters.value = { ...toDashboardFilters(value, domain), ...utm }
    if (type === 'domain')
      filters.value = { ...toDashboardFilters(slug, value), ...utm }
  }

  function clearUtmFilter(type: 'utm_source' | 'utm_campaign') {
    const next = { ...filters.value }
    delete next[type]
    filters.value = next
  }

  function clearFilters() {
    filters.value = {}
  }

  function applyRouteState(state: AnalysisQueryState) {
    datePreset.value = state.datePreset
    updateDateRange(state.datePreset
      ? computeDateRange(state.datePreset, locale.value)
      : state.dateRange ?? computeDateRange('last-7d', locale.value))
    filters.value = {
      ...toDashboardFilters(state.slugs, state.domain),
      ...(state.utm_campaign !== undefined ? { utm_campaign: state.utm_campaign } : {}),
      ...(state.utm_source !== undefined ? { utm_source: state.utm_source } : {}),
    }
    viewMode.value = state.view
    heatmapMetric.value = state.metric
  }

  return {
    dateRange,
    datePreset,
    filters,
    viewMode,
    heatmapMetric,
    updateDateRange,
    selectPreset,
    selectCustomRange,
    updateFilter,
    clearUtmFilter,
    clearFilters,
    applyRouteState,
  }
})
