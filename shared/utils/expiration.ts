export const durationUnits = { minutes: 60, hours: 3600, days: 86400 } as const
export type DurationUnit = keyof typeof durationUnits
export interface Duration {
  amount: number
  unit: DurationUnit
}
export const presets = {
  '1h': 3600,
  '1d': 86400,
  '7d': 7 * 86400,
  '30d': 30 * 86400,
  '1y': 365 * 86400,
} as const
export type RelativeExpiration = keyof typeof presets | Duration

export function expiresAfter(duration: RelativeExpiration, now = Math.floor(Date.now() / 1000)) {
  const seconds =
    typeof duration === 'string'
      ? presets[duration]
      : duration.amount * durationUnits[duration.unit]
  return now + seconds
}
