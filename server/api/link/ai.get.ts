import { defineHandler, defineRouteMeta } from 'nitro'
import type { H3Event } from 'nitro/h3'
import { getValidatedQuery } from 'nitro/h3'
import { z } from 'zod'

import { APP_CONFIG } from '#shared/config/app'

import { getRuntimeConfig } from '../../config/runtime'
import { normalizeSlug } from '../../services/link-store'
import { type AiChatMessage, runAiJsonCompletion } from '../../utils/ai'

defineRouteMeta({
  openAPI: {
    description: 'Generate a slug using AI based on the URL',
    security: [{ bearerAuth: [] }],
    parameters: [
      {
        name: 'url',
        in: 'query',
        required: true,
        schema: { type: 'string', format: 'uri' },
        description: 'The URL to generate a slug for',
      },
    ],
  },
})

function fallbackSlug(event: H3Event, url: string): string {
  let source = 'link'

  try {
    const urlObj = new URL(url)
    const pathSegments = urlObj.pathname.split('/').filter(Boolean)
    source = pathSegments.at(-1) ?? urlObj.hostname
  } catch {
    source = 'link'
  }

  const sanitizedSlug =
    source
      .replace(/[^A-Z0-9-]/gi, '-')
      .slice(0, 50)
      .replace(/^-+|-+$/g, '') || 'link'

  return normalizeSlug(event, sanitizedSlug)
}

export default defineHandler(async (event) => {
  const { url } = await getValidatedQuery(event, z.object({ url: z.url() }))
  const { aiPrompt } = getRuntimeConfig(event)
  const { slugRegex } = APP_CONFIG

  const messages: AiChatMessage[] = [
    { role: 'system', content: aiPrompt.replace('{slugRegex}', slugRegex.toString()) },
    { role: 'user', content: 'https://www.cloudflare.com/' },
    { role: 'assistant', content: '{"slug": "cloudflare"}' },
    { role: 'user', content: 'https://github.com/nuxt/' },
    { role: 'assistant', content: '{"slug": "nuxt"}' },
    { role: 'user', content: 'https://sink.cool/' },
    { role: 'assistant', content: '{"slug": "sink-cool"}' },
    { role: 'user', content: 'https://github.com/miantiao-me/sink' },
    { role: 'assistant', content: '{"slug": "sink"}' },
    { role: 'user', content: url },
  ]

  const result = await runAiJsonCompletion(event, messages, 'slug generation')
  const slug = typeof result?.slug === 'string' ? result.slug.trim() : ''
  return {
    slug: slug ? normalizeSlug(event, slug) : fallbackSlug(event, url),
  }
})
