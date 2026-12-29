import { useAnalysisStore } from '../../src/stores/useAnalysisStore'

describe('useAnalysisStore', () => {
  it('replaces the opposite dimension when selecting a metric from a chart', () => {
    const { updateFilter } = useAnalysisStore.getState()
    useAnalysisStore.setState({
      filters: { slug: 'one', excludeCountry: 'US,DE', utm_source: 'label' },
    })
    updateFilter('country', 'US')
    updateFilter('excludeUtmSource', '')
    expect(useAnalysisStore.getState().filters).toEqual({
      slug: 'one',
      country: 'US',
      excludeUtmSource: '',
    })
    useAnalysisStore.setState({ filters: {} })
  })

  it('replaces the active slug or device filter while keeping unrelated dimensions', () => {
    const { selectMetric } = useAnalysisStore.getState()
    useAnalysisStore.setState({ filters: { slug: 'one,two', country: 'US', device: 'desktop' } })
    selectMetric('slug', 'two', true)
    selectMetric('device', 'Tablet, XL', true)
    expect(useAnalysisStore.getState().filters).toEqual({
      excludeSlug: 'two',
      country: 'US',
      excludeDevice: '["Tablet, XL"]',
    })
    selectMetric('slug', 'one')
    selectMetric('device', '')
    expect(useAnalysisStore.getState().filters).toEqual({
      slug: 'one',
      country: 'US',
      device: '[""]',
    })
  })

  beforeEach(() => {
    useAnalysisStore.getState().syncFromQuery({
      datePreset: 'last-7d',
      slugs: [],
      dimensions: {},
      view: 'trend',
      metric: 'visits',
    })
  })

  it('switches between preset and custom date ranges', () => {
    useAnalysisStore.getState().setCustomDateRange(1000, 2000)
    expect(useAnalysisStore.getState().datePreset).toBeNull()
    expect(useAnalysisStore.getState().dateRange).toEqual({ startAt: 1000, endAt: 2000 })

    useAnalysisStore.getState().selectPreset('today')
    expect(useAnalysisStore.getState().datePreset).toBe('today')
    expect(useAnalysisStore.getState().dateRange.endAt).toBeGreaterThanOrEqual(
      useAnalysisStore.getState().dateRange.startAt,
    )
  })

  it('preserves empty string UTM filter values and clears them explicitly', () => {
    useAnalysisStore.getState().updateFilter('utm_source', '')
    expect(useAnalysisStore.getState().filters.utm_source).toBe('')

    useAnalysisStore.getState().updateFilter('domain', '')
    expect(useAnalysisStore.getState().filters.domain).toBeUndefined()

    useAnalysisStore.getState().updateFilter('utm_source', undefined)
    expect(useAnalysisStore.getState().filters).not.toHaveProperty('utm_source')
  })

  it('syncs query state including view mode, heatmap metric, slugs, and dimensions', () => {
    useAnalysisStore.getState().syncFromQuery({
      datePreset: null,
      dateRange: [100, 200],
      slugs: ['alpha', 'beta'],
      domain: 'go.example.com',
      dimensions: {
        country: 'US',
        browser: 'Chrome',
        utm_campaign: 'spring',
      },
      view: 'heatmap',
      metric: 'visitors',
    })

    const state = useAnalysisStore.getState()
    expect(state.datePreset).toBeNull()
    expect(state.dateRange).toEqual({ startAt: 100, endAt: 200 })
    expect(state.filters).toEqual({
      slug: 'alpha,beta',
      domain: 'go.example.com',
      country: 'US',
      browser: 'Chrome',
      utm_campaign: 'spring',
    })
    expect(state.viewMode).toBe('heatmap')
    expect(state.heatmapMetric).toBe('visitors')
  })
})
