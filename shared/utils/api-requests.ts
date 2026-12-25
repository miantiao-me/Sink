import { Semaphore } from 'es-toolkit'
import { FetchError } from 'ofetch'

import { RequestCooldown } from './rate-limit'

// Only browser clients use this queue. Never share cooldowns across SSR requests.
const analyticsSlots = new Semaphore(3)
const cooldowns = new Map<string, RequestCooldown>()

export class RateLimitError extends Error {
  readonly status = 429
  constructor() {
    super('Too many requests. Please try again later.')
  }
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
    if (cooldowns.get(origin)?.active) throw new RateLimitError()
    cooldowns.delete(origin)
    return await send()
  } catch (error) {
    if (error instanceof FetchError && error.response?.status === 429) {
      const cooldown = cooldowns.get(origin) ?? new RequestCooldown()
      cooldown.extend(error.response.headers.get('Retry-After'))
      cooldowns.set(origin, cooldown)
    }
    throw error
  } finally {
    if (analytics) analyticsSlots.release()
  }
}
