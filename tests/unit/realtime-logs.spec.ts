import { useRealtimeStore } from '../../src/stores/useRealtimeStore'

describe('useRealtimeStore', () => {
  beforeEach(() => {
    useRealtimeStore.setState({
      timeName: 'last-1h',
      filters: {},
      isPaused: false,
      pulses: {},
    })
  })

  it('updates preset window and toggles pause state', () => {
    useRealtimeStore.getState().selectPreset('last-10m')
    const state = useRealtimeStore.getState()
    expect(state.timeName).toBe('last-10m')
    expect(state.timeRange.endAt - state.timeRange.startAt).toBeGreaterThanOrEqual(590)
    expect(state.timeRange.endAt - state.timeRange.startAt).toBeLessThanOrEqual(610)

    state.togglePaused()
    expect(useRealtimeStore.getState().isPaused).toBe(true)
    useRealtimeStore.getState().setPaused(false)
    expect(useRealtimeStore.getState().isPaused).toBe(false)
  })

  it('aggregates city pulses, ignores invalid coordinates, and caps pulse count at 60', () => {
    const store = useRealtimeStore.getState()

    store.recordPulse('Null Island', '', 0, 0)
    store.recordPulse('Invalid', 'US', Number.NaN, 10)
    expect(Object.keys(useRealtimeStore.getState().pulses)).toHaveLength(0)

    store.recordPulse('San Francisco', 'US', -122.4194, 37.7749)
    store.recordPulse('San Francisco', 'US', -122.4194, 37.7749)
    expect(Object.values(useRealtimeStore.getState().pulses)).toEqual([
      {
        id: '-122.42,37.77',
        city: 'San Francisco',
        country: 'US',
        coordinates: [-122.4194, 37.7749],
        count: 2,
      },
    ])

    for (let i = 1; i <= 70; i++)
      useRealtimeStore.getState().recordPulse(`City-${i}`, 'US', i, i * 0.5)

    expect(Object.keys(useRealtimeStore.getState().pulses)).toHaveLength(60)
  })

  it('clears pulses when updating filters', () => {
    useRealtimeStore.getState().recordPulse('Tokyo', 'JP', 139.69, 35.68)
    expect(Object.keys(useRealtimeStore.getState().pulses)).toHaveLength(1)

    useRealtimeStore.getState().updateFilter('domain', 'go.example.com')
    expect(useRealtimeStore.getState().filters).toEqual({ domain: 'go.example.com' })
    expect(useRealtimeStore.getState().pulses).toEqual({})
  })
})
