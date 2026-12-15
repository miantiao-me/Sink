import type { H3Event } from 'h3'
import { fetchRedirects } from './fetch-redirects'

export function fetchTrustedTarget(event: H3Event, url: string, init: RequestInit): Promise<Response> {
  const origins = String(useRuntimeConfig(event).outboundTrustedOrigins).split(',').map(value => value.trim())
  return fetchRedirects(url, init, (target, options) => {
    if (!origins.includes(target.origin))
      throw new Error('Outbound origin is not trusted')
    return fetch(target, options)
  })
}
