import { getScaledFeatureColor, resolveCountryCode } from '../../src/lib/geo-chart'

describe('country traffic map', () => {
  it('distinguishes the long tail from countries with no visits', () => {
    const counts = [0, 1, 87, 141, 398, 1060, 5582]
    const colors = counts.map((count) => getScaledFeatureColor(count, 5582))
    expect(new Set(colors).size).toBe(counts.length)
    expect(getScaledFeatureColor(0, 0)).toBe(colors[0])
    expect(getScaledFeatureColor(1, 1)).toBe(colors.at(-1))
  })

  it('matches country codes from either GeoJSON properties or feature IDs', () => {
    expect(resolveCountryCode({ id: 156, properties: { ISO_A2: 'cn' } })).toBe('CN')
    expect(resolveCountryCode({ id: 'sg' })).toBe('SG')
  })
})
