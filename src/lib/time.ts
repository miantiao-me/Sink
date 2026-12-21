import {
  endOfDay,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subHours,
  subMinutes,
} from 'date-fns'

import type { AnalysisDatePreset, RealtimeWindow } from './dashboard-query'

const dateTimeFormatCache = new Map<string, Intl.DateTimeFormat>()

function getCachedFormatter(
  key: string,
  locale: string | undefined,
  options: Intl.DateTimeFormatOptions,
): Intl.DateTimeFormat {
  const cacheKey = `${key}:${locale ?? ''}`
  let formatter = dateTimeFormatCache.get(cacheKey)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(locale, options)
    dateTimeFormatCache.set(cacheKey, formatter)
  }
  return formatter
}

export function getTimeZone(): string {
  if (typeof Intl === 'undefined') return 'Etc/UTC'

  return new Intl.DateTimeFormat().resolvedOptions().timeZone
}

export function shortDate(unix = 0, locale?: string): string {
  return getCachedFormatter('date-short', locale, { dateStyle: 'short' }).format(unix * 1000)
}

export function longDate(unix = 0, locale?: string): string {
  return getCachedFormatter('date-long', locale, { dateStyle: 'long' }).format(unix * 1000)
}

export function shortTime(unix = 0, locale?: string): string {
  return getCachedFormatter('time-short', locale, { timeStyle: 'short' }).format(unix * 1000)
}

export function date2unix(dateValue: Date, type?: 'start' | 'end'): number {
  const target =
    type === 'start' ? startOfDay(dateValue) : type === 'end' ? endOfDay(dateValue) : dateValue
  return Math.floor(target.getTime() / 1000)
}

export function unix2date(unix: number): Date {
  return new Date(unix * 1000)
}

export function getWeekdayNames(
  style: 'long' | 'short' | 'narrow' = 'short',
  locale?: string,
): string[] {
  const formatter = getCachedFormatter(`weekday-${style}`, locale, { weekday: style })
  // 2024-01-01 is Monday
  return Array.from({ length: 7 }, (_, i) => formatter.format(new Date(2024, 0, 1 + i)))
}

export function computeDateRange(name: AnalysisDatePreset): [number, number] {
  const current = new Date()
  const endAt = date2unix(current)

  const presets: Record<AnalysisDatePreset, () => [number, number]> = {
    today: () => [date2unix(current, 'start'), endAt],
    'last-24h': () => [date2unix(subHours(current, 24)), endAt],
    'this-week': () => [date2unix(startOfWeek(current, { weekStartsOn: 1 }), 'start'), endAt],
    'last-7d': () => [date2unix(subDays(current, 7)), endAt],
    'this-month': () => [date2unix(startOfMonth(current), 'start'), endAt],
    'last-30d': () => [date2unix(subDays(current, 30)), endAt],
    'last-90d': () => [date2unix(subDays(current, 90)), endAt],
  }

  return presets[name]?.() ?? presets['last-7d']()
}

export function computeRealtimeRange(name: RealtimeWindow): [number, number] {
  const current = new Date()
  const endAt = date2unix(current)

  switch (name) {
    case 'today':
      return [date2unix(current, 'start'), endAt]
    case 'last-5m':
      return [date2unix(subMinutes(current, 5)), endAt]
    case 'last-10m':
      return [date2unix(subMinutes(current, 10)), endAt]
    case 'last-30m':
      return [date2unix(subMinutes(current, 30)), endAt]
    case 'last-1h':
      return [date2unix(subHours(current, 1)), endAt]
    case 'last-6h':
      return [date2unix(subHours(current, 6)), endAt]
    case 'last-12h':
      return [date2unix(subHours(current, 12)), endAt]
    case 'last-24h':
      return [date2unix(subHours(current, 24)), endAt]
  }
}
