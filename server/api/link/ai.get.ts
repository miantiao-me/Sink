import { defineHandler, defineRouteMeta } from 'nitro'
import type { H3Event } from 'nitro/h3'
import { createError, getValidatedQuery } from 'nitro/h3'
import { z } from 'zod'

import { APP_CONFIG } from '#shared/config/app'

import { getRuntimeConfig } from '../../config/runtime'
import type { AiChatResponse } from '../../utils/ai'
import { parseAiResponse } from '../../utils/ai'
import { requireCloudflareEnv } from '../../utils/bindings'
import { normalizeSlug } from '../../utils/link-store'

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
  const url = (
    await getValidatedQuery(
      event,
      z.object({
        url: z.url(),
      }),
    )
  ).url
  const { AI } = requireCloudflareEnv(event)

  if (!AI) {
    throw createError({ status: 501, statusText: 'AI not enabled' })
  }

  const { aiPrompt, aiModel } = getRuntimeConfig(event)
  const { slugRegex } = APP_CONFIG

  const messages = [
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

  let response: AiChatResponse
  try {
    // @ts-expect-error Workers AI supports model-specific chat template options at runtime.
    response = (await AI.run(aiModel as keyof AiModels, {
      messages,
      chat_template_kwargs: {
        enable_thinking: false,
        thinking: false,
      },
    })) as AiChatResponse
  } catch (error) {
    console.warn('Workers AI slug generation failed; using fallback.', error)
    return { slug: fallbackSlug(event, url) }
  }

  const result = parseAiResponse(response)
  const slug = typeof result.slug === 'string' ? result.slug.trim() : ''
  if (!slug) {
    return { slug: fallbackSlug(event, url) }
  }

  return {
    slug: normalizeSlug(event, slug),
  }
})
