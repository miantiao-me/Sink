import { defineHandler } from 'nitro'
import { getValidatedQuery } from 'nitro/h3'

import { QuerySchema } from '#shared/schemas/query'

import type { AnalyticsRow } from '../../utils/analytics-fields'
import { readAccessLog } from '../../utils/analytics-fields'
import { buildEventsQuery } from '../../utils/analytics-queries'
import { useWAE } from '../../utils/cloudflare'

function eventId(event: AnalyticsRow): string {
  const keys = Object.keys(event) as (keyof AnalyticsRow)[]
  const source = keys
    .sort()
    .map((key) => `${key}\0${event[key]}`)
    .join('\x01')
  let first = 0x811c9dc5
  let second = 0x9e3779b9

  for (let index = 0; index < source.length; index++) {
    const code = source.charCodeAt(index)
    first = Math.imul(first ^ code, 0x01000193)
    second = Math.imul(second ^ code, 0x85ebca6b)
  }

  return `wae_${(first >>> 0).toString(36)}${(second >>> 0).toString(36)}`
}

function toAccessEvents(events: AnalyticsRow[]) {
  const occurrences = new Map<string, number>()
  return events.map((event) => {
    const baseId = eventId(event)
    const occurrence = occurrences.get(baseId) ?? 0
    occurrences.set(baseId, occurrence + 1)
    return {
      ...readAccessLog(event),
      ip: undefined,
      id: `${baseId}_${occurrence}`,
      timestamp: Math.floor(new Date(`${event.timestamp}Z`).getTime() / 1000),
    }
  })
}

export default defineHandler(async (event) => {
  const query = await getValidatedQuery(event, QuerySchema.parse)

  const { data } = await useWAE(event, await buildEventsQuery(query, event))
  return toAccessEvents(data)
})
