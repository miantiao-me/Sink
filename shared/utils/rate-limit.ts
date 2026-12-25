export function parseRetryAfterSeconds(header: string | null, now = Date.now()): number {
  const value = header?.trim()
  if (!value) return 1
  const seconds = Number(value)
  if (Number.isFinite(seconds)) return Math.max(0.5, seconds)
  const date = Date.parse(value)
  return Number.isFinite(date) ? Math.max(0.5, (date - now) / 1000) : 1
}

export class RequestCooldown {
  private until = 0

  get active() {
    return Date.now() < this.until
  }

  extend(header: string | null) {
    const now = Date.now()
    const delay = Math.ceil(parseRetryAfterSeconds(header, now) * 1000)
    this.until = Math.max(this.until, now + delay)
    return delay
  }
}
