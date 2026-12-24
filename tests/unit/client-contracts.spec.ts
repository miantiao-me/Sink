import { analyticsRange, analyticsUnit, metricTotal } from '../../shared/utils/analytics-range'
import { buildShortUrl, duplicateTarget, parseConfiguredDomains } from '../../shared/utils/domain'
import { formatCompactCount, formatNumber, formatPercent } from '../../shared/utils/number'
import { parseRetryAfterSeconds, RequestCooldown } from '../../shared/utils/rate-limit'

describe('client contracts', () => {
  it('keeps rolling dates at the same local time and starts the calendar week on Monday', () => {
    const now = new Date(2026, 2, 11, 13, 40)
    expect(analyticsRange('last-7d', now)).toEqual({
      startAt: new Date(2026, 2, 4, 13, 40).getTime() / 1000,
      endAt: now.getTime() / 1000,
    })
    expect(analyticsRange('this-week', now).startAt).toBe(new Date(2026, 2, 9).getTime() / 1000)
    const day = analyticsRange('last-24h', now)
    expect(day.endAt - day.startAt).toBe(86400)
    expect(analyticsUnit(day.startAt, day.endAt)).toBe('hour')
    expect(analyticsUnit(day.startAt, day.endAt + 1)).toBe('day')
    expect(analyticsUnit(1, 3601)).toBe('minute')
  })

  it('counts hidden ranks and uses all visits for referral shares', () => {
    const rows = Array.from({ length: 12 }, () => ({ count: 2 }))
    expect(metricTotal('country', rows, 50)).toBe(24)
    expect(metricTotal('referer', rows, 50)).toBe(50)
    expect(metricTotal('referer', rows, 0)).toBe(0)
  })

  it('keeps small percentages distinct from zero', () => {
    expect(formatPercent(0, 'en-US')).toBe('0%')
    expect(formatPercent(0.01, 'en-US')).toBe('<0.1%')
    expect(formatPercent(0.1, 'en-US')).toBe('0.1%')
    expect(formatCompactCount(1250000, 'en-US')).toBe('1.3M')
    expect(formatNumber(12500, 'en-US')).toBe('12,500')
  })

  it('normalizes domain choices and drops only the query before a fragment for lookup', () => {
    expect(parseConfiguredDomains(['Go.Test', 'https://go.test/', 'go.test/path'])).toEqual([
      'go.test',
    ])
    expect(buildShortUrl('https://sink.test/', '/docs', 'Go.Test')).toBe('https://go.test/docs')
    expect(duplicateTarget(' https://go.test/a?q=1#/app?q=2 ')).toBe('https://go.test/a#/app?q=2')
    expect(duplicateTarget('https://go.test/#?q')).toBe('https://go.test/#?q')
    expect(duplicateTarget('mailto:user@example.com')).toBeUndefined()
  })

  it('honors HTTP dates and never shortens an active cooldown after another response', () => {
    const now = Date.UTC(2026, 1, 1)
    expect(parseRetryAfterSeconds(new Date(now + 5000).toUTCString(), now)).toBe(5)
    expect(parseRetryAfterSeconds('0')).toBe(0.5)
    expect(parseRetryAfterSeconds('invalid')).toBe(1)
    expect(parseRetryAfterSeconds(null)).toBe(1)
    const clock = vi.spyOn(Date, 'now').mockReturnValue(now)
    try {
      const cooldown = new RequestCooldown()
      cooldown.extend('5')
      cooldown.extend('1')
      clock.mockReturnValue(now + 4999)
      expect(cooldown.active).toBe(true)
      clock.mockReturnValue(now + 5000)
      expect(cooldown.active).toBe(false)
    } finally {
      clock.mockRestore()
    }
  })
})
