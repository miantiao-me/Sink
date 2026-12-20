import { useMemo } from 'react'

import { APP_CONFIG } from '#shared/config/app'
import { parseConfiguredDomains } from '#shared/utils/domain'
import { createLinkSearchResolver } from '#shared/utils/link-search'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'

export function useLinkSearchSelector() {
  const domains = useRuntimeConfigStore((state) => state.config.domains)

  return useMemo(() => {
    const currentHost = typeof window !== 'undefined' ? window.location.host : ''
    return createLinkSearchResolver({
      hosts: [currentHost, ...parseConfiguredDomains(domains)].filter(Boolean),
      slugRegex: APP_CONFIG.slugRegex,
      reserveSlug: APP_CONFIG.reserveSlug,
    })
  }, [domains])
}
