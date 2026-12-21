import { useEffect, useState } from 'react'

import { stripUrlQuery } from '#shared/utils/link-search'
import { apiFetch } from '@/lib/api'
import type { DashboardLinkSearchItem } from '@/types/dashboard-links'

export function useDuplicateLink(url: string, currentSlug?: string) {
  const [result, setResult] = useState<{ url: string; matches: DashboardLinkSearchItem[] }>()
  const target = stripUrlQuery(url)

  useEffect(() => {
    if (!target) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const matches = await apiFetch<DashboardLinkSearchItem[]>('/api/link/search', {
          method: 'POST',
          body: { url: target, limit: 20 },
          signal: controller.signal,
        })
        if (!controller.signal.aborted) setResult({ url: target, matches })
      } catch (error) {
        if (!controller.signal.aborted) console.error(error)
      }
    }, 300)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [target])

  if (result && result.url === target) {
    return result.matches.find((item) => item.slug !== currentSlug)
  }
}
