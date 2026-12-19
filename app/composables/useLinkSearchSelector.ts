import { parseConfiguredDomains } from '#shared/utils/domain'
import { createLinkSearchResolver } from '#shared/utils/link-search'

export function useLinkSearchSelector() {
  const requestUrl = useRequestURL()
  const runtimePublic = useRuntimeConfig().public
  const { slugRegex, reserveSlug } = useAppConfig()

  return createLinkSearchResolver({
    hosts: [requestUrl.host, ...parseConfiguredDomains(runtimePublic.domains)],
    slugRegex,
    reserveSlug,
  })
}
