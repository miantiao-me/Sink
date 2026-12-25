import { destr } from 'destr'
import { isPlainObject } from 'es-toolkit/predicate'
import type { H3Event } from 'nitro/h3'
import { createError } from 'nitro/h3'

import { getRuntimeConfig } from '../config/runtime'
import { requireCloudflareEnv } from './bindings'

export interface AiChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export interface AiChatResponse {
  response?: string
  choices?: { message?: { content?: string } }[]
}

function stripCodeFence(content: string): string {
  const trimmed = content.trim()
  if (!trimmed.startsWith('```') || !trimmed.endsWith('```')) {
    return trimmed
  }

  const lines = trimmed.split('\n')
  const firstLine = lines[0]?.trim()
  if (lines.length < 2 || (firstLine !== '```' && firstLine !== '```json')) {
    return trimmed
  }

  lines.shift()
  lines.pop()
  return lines.join('\n').trim()
}

export function parseAiResponse(response: AiChatResponse): Record<string, unknown> {
  const content = response.response ?? response.choices?.[0]?.message?.content ?? ''
  if (!content.trim()) return {}

  const parsed = destr(stripCodeFence(content))
  return isPlainObject(parsed) ? parsed : {}
}

/**
 * Runs a Workers AI JSON chat completion. Throws 501 when the AI binding is absent;
 * logs and returns null on model/runtime failure so callers can serve deterministic fallbacks.
 */
export async function runAiJsonCompletion(
  event: H3Event,
  messages: AiChatMessage[],
  taskLabel: string,
): Promise<Record<string, unknown> | null> {
  const { AI } = requireCloudflareEnv(event)
  if (!AI) {
    throw createError({ status: 501, statusText: 'AI not enabled' })
  }

  const { aiModel } = getRuntimeConfig(event)
  try {
    // @ts-expect-error Workers AI supports model-specific chat template options at runtime.
    const response = (await AI.run(aiModel as keyof AiModels, {
      messages,
      chat_template_kwargs: {
        enable_thinking: false,
        thinking: false,
      },
    })) as AiChatResponse
    return parseAiResponse(response)
  } catch (error) {
    console.warn(`Workers AI ${taskLabel} failed; using fallback.`, error)
    return null
  }
}
