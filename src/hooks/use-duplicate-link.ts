import { useEffect, useState } from 'react'

import { DUPLICATE_CHECK_DELAY, DUPLICATE_CHECK_LIMIT } from '#shared/config/link-defaults'
import { duplicateTarget } from '#shared/utils/domain'
import { apiFetch } from '@/lib/api'
import type { DashboardLinkSearchItem } from '@/types/dashboard-links'

export function useDuplicateLink(url: string, currentSlug?: string) {
  const [result, setResult] = useState<{ url: string; matches: DashboardLinkSearchItem[] }>()
  const target = duplicateTarget(url)

  useEffect(() => {
    if (!target) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const matches = await apiFetch<DashboardLinkSearchItem[]>('/api/link/search', {
          method: 'POST',
          body: { url: target, limit: DUPLICATE_CHECK_LIMIT },
          signal: controller.signal,
        })
        if (!controller.signal.aborted) setResult({ url: target, matches })
      } catch (error) {
        if (!controller.signal.aborted) console.error(error)
      }
    }, DUPLICATE_CHECK_DELAY)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [target])

  if (result && result.url === target) {
    return result.matches.find((item) => item.slug.toLowerCase() !== currentSlug?.toLowerCase())
  }
}
