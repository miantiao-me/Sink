import { computePercentDelta, computePreviousRange } from '../../shared/utils/analytics-range'

describe('analytics-range helpers', () => {
  it('computes the immediately preceding equal-length range', () => {
    expect(computePreviousRange({ startAt: 2000, endAt: 3000 }, 5000)).toEqual({
      startAt: 999,
      endAt: 1999,
    })
  })

  it('caps future endAt to nowUnix for partial-day comparisons', () => {
    expect(computePreviousRange({ startAt: 2000, endAt: 5000 }, 2600)).toEqual({
      startAt: 1399,
      endAt: 1999,
    })
  })

  it('computes rounded percent deltas and handles zero baselines', () => {
    expect(computePercentDelta(150, 100)).toBe(50)
    expect(computePercentDelta(75, 100)).toBe(-25)
    expect(computePercentDelta(0, 0)).toBeNull()
    expect(computePercentDelta(10, 0)).toBeNull()
  })
})
