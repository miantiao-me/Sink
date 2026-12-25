import { z } from 'zod'

import { LinkCheckRequestSchema } from '../../shared/schemas/link-check'
import type { LinkProbeResult } from '../../shared/types/link-check'
import { toErrorMessage } from '../../shared/utils/error'
import { fetchRedirects, OutboundPolicyError } from '../utils/fetch-redirects'
import { isPublicHttpUrl } from '../utils/public-url'

const probeRequestSchema = z.object({
  url: z.string(),
  timeout: LinkCheckRequestSchema.shape.timeout,
})

async function probeUrl(url: string, timeout: number, headers: Headers): Promise<LinkProbeResult> {
  try {
    if (!isPublicHttpUrl(url)) {
      throw new OutboundPolicyError('URL is not allowed for server-side checking')
    }

    // Each hop uses this Worker's public-only network path and Cloudflare's outbound IP checks.
    const response = await fetchRedirects(
      url,
      { method: 'GET', headers, signal: AbortSignal.timeout(timeout * 1000) },
      (target, options) => fetch(target, options),
    )
    await response.body?.cancel().catch(() => undefined)
    return { status: response.status, ok: response.status < 400 }
  } catch (error) {
    return {
      status: 0,
      ok: false,
      ...(error instanceof OutboundPolicyError ? { skipped: true } : {}),
      error: toErrorMessage(error, 300),
    }
  }
}

export default {
  async fetch(request: Request): Promise<Response> {
    if (request.method !== 'POST') return new Response(null, { status: 405 })
    const parsed = probeRequestSchema.safeParse(await request.json().catch(() => null))
    if (!parsed.success) return new Response(null, { status: 400 })

    const headers = new Headers()
    for (const name of ['accept-language', 'user-agent']) {
      const value = request.headers.get(name)
      if (value) headers.set(name, value)
    }

    return Response.json(await probeUrl(parsed.data.url, parsed.data.timeout, headers))
  },
}
