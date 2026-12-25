import { isPublicHttpUrl } from './public-url'

type FetchHop = (url: URL, init: RequestInit) => Promise<Response>

export class OutboundPolicyError extends Error {}

export async function fetchRedirects(
  target: string,
  options: RequestInit,
  fetchHop: FetchHop,
): Promise<Response> {
  let url = new URL(target)
  const init = { ...options, headers: new Headers(options.headers), redirect: 'manual' as const }
  for (let count = 0; ; count++) {
    if (url.username || url.password || !isPublicHttpUrl(url.href))
      throw new OutboundPolicyError('Outbound target is not allowed')
    const response = await fetchHop(url, init)
    const location = response.headers.get('location')
    if (!location || ![301, 302, 303, 307, 308].includes(response.status)) return response

    await response.body?.cancel()
    if (count >= 5) throw new Error('Too many outbound redirects')
    const next = new URL(location, url)
    const switchToGet =
      (response.status === 303 && init.method !== 'HEAD') ||
      ([301, 302].includes(response.status) && init.method === 'POST')
    if (switchToGet) {
      init.method = 'GET'
      init.body = undefined
      for (const header of [
        'content-type',
        'content-length',
        'content-encoding',
        'content-language',
        'content-location',
      ])
        init.headers.delete(header)
    } else if (init.body) {
      throw new Error('Cannot replay a streamed request body')
    }
    if (next.origin !== url.origin) {
      // Snapshot keys before deleting so mutating `Headers` cannot skip entries.
      for (const key of Array.from(init.headers.keys())) {
        if (!['accept', 'accept-language', 'user-agent'].includes(key)) init.headers.delete(key)
      }
    }
    url = next
  }
}
