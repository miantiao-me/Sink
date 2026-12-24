import { Semaphore } from 'es-toolkit'
import { FetchError } from 'ofetch'

// Only browser clients use this queue. Never share cooldowns across SSR requests.
const analyticsSlots = new Semaphore(3)
const blockedUntil = new Map<string, number>()

export class RateLimitError extends Error {
  readonly status = 429
  constructor() {
    super('Too many requests. Please try again later.')
  }
}

function retryAt(value: string | null, now: number) {
  const seconds = Number(value)
  if (value?.trim() && Number.isFinite(seconds)) return now + Math.max(500, seconds * 1000)
  const date = Date.parse(value ?? '')
  return date > now ? date : now + 1000
}

export async function runApiRequest<T>(
  origin: string,
  path: string,
  signal: AbortSignal | null | undefined,
  send: () => Promise<T>,
): Promise<T> {
  const analytics = path.startsWith('/api/stats/') || path.startsWith('/api/logs/')
  if (analytics) await analyticsSlots.acquire()
  try {
    signal?.throwIfAborted()
    if ((blockedUntil.get(origin) ?? 0) > Date.now()) throw new RateLimitError()
    blockedUntil.delete(origin)
    return await send()
  } catch (error) {
    if (error instanceof FetchError && error.response?.status === 429) {
      const until = retryAt(error.response.headers.get('Retry-After'), Date.now())
      blockedUntil.set(origin, Math.max(until, blockedUntil.get(origin) ?? 0))
    }
    throw error
  } finally {
    if (analytics) analyticsSlots.release()
  }
}
