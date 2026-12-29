import { destr } from 'destr'

// Preserve comma-separated filters in existing URLs. Use a JSON list only
// when the exact labels would otherwise be ambiguous or disappear.
export function serializeMetricValues(field: string, values: string[]): string {
  if (field.startsWith('utm_')) return values[0] ?? ''
  return values.some(
    (value) => !value || value !== value.trim() || value.includes(',') || value.startsWith('["'),
  )
    ? JSON.stringify(values)
    : values.join(',')
}

export function parseMetricValues(value: string): string[] {
  if (value.startsWith('["')) {
    const list = destr<unknown>(value)
    if (Array.isArray(list) && list.length && list.every((item) => typeof item === 'string'))
      return list
  }
  return value.split(',')
}
