import type { H3Event } from 'nitro/h3'

import { getRuntimeConfig } from '../config/runtime'
import { fetchRedirects, OutboundPolicyError } from './fetch-redirects'

export function fetchTrustedTarget(
  event: H3Event,
  url: string,
  init: RequestInit,
): Promise<Response> {
  const origins = String(getRuntimeConfig(event).outboundTrustedOrigins)
    .split(',')
    .map((value) => value.trim())
  return fetchRedirects(url, init, (target, options) => {
    if (!origins.includes(target.origin))
      throw new OutboundPolicyError('Outbound origin is not trusted')
    return fetch(target, options)
  })
}
