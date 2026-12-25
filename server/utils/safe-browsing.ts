import type { H3Event } from 'nitro/h3'

import { getRuntimeConfig } from '../config/runtime'

export async function isSafeUrl(event: H3Event, url: string): Promise<boolean> {
  const { safeBrowsingDoh } = getRuntimeConfig(event)
  if (!safeBrowsingDoh) return true

  let hostname: string
  try {
    hostname = new URL(url).hostname
  } catch {
    return true
  }

  try {
    const dohUrl = new URL(safeBrowsingDoh)
    dohUrl.searchParams.set('type', 'A')
    dohUrl.searchParams.set('name', hostname)

    const response = await fetch(dohUrl, {
      headers: { accept: 'application/dns-json' },
      redirect: 'manual',
      signal: AbortSignal.timeout(5000),
      cf: {
        cacheEverything: true,
        cacheTtlByStatus: { '200-299': 3600 },
      },
    } as RequestInit)

    if (!response.ok) {
      await response.body?.cancel()
      return true
    }

    const dnsResult = (await response.json()) as { Answer?: Array<{ data: string }> }
    if (dnsResult && Array.isArray(dnsResult.Answer)) {
      const isBlocked = dnsResult.Answer.some((answer) => answer.data === '0.0.0.0')
      return !isBlocked
    }
  } catch (e) {
    console.warn('isSafeUrl check failed:', hostname, e)
  }
  return true
}
