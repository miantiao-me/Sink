import { chunk } from 'es-toolkit/array'
import { defineHandler, defineRouteMeta } from 'nitro'
import { createError, isError, readBody, setResponseHeader } from 'nitro/h3'

import type { ImportResult } from '#shared/schemas/import'
import { ImportDataSchema } from '#shared/schemas/import'
import { nanoid } from '#shared/schemas/link'
import { normalizeDomain } from '#shared/utils/domain'

import { getRuntimeConfig } from '../../config/runtime'
import { createLinks, normalizeSlug } from '../../services/link-store'
import { normalizeLinkPasswordForStorage } from '../../utils/link-password'
import { assertLinkWritesAllowed, assertProxyPermission } from '../../utils/link-processing'
import { parseValidated } from '../../utils/validation'

defineRouteMeta({
  openAPI: {
    description: 'Import links from exported data',
    security: [{ bearerAuth: [] }],
    requestBody: {
      required: true,
      content: { 'application/json': {} },
    },
  },
})

// h3 errors carry their text in `statusText` while `message` may stay empty.
function describeImportError(error: unknown): string {
  if (isError(error)) return error.message || error.statusText || 'Unknown error'
  if (error instanceof Error) return error.message || 'Unknown error'
  return 'Unknown error'
}

function getImportLinkCount(body: unknown): number {
  if (Array.isArray(body)) return body.length
  if (body && typeof body === 'object' && 'links' in body && Array.isArray(body.links))
    return body.links.length
  return 0
}

export default defineHandler(async (event) => {
  assertLinkWritesAllowed(event, 'import')

  const {
    importRequestLimit,
    public: { reservedSlugs },
  } = getRuntimeConfig(event)
  const rawBody = await readBody(event)
  if (getImportLinkCount(rawBody) > importRequestLimit) {
    throw createError({
      status: 400,
      statusText: `Too many links. Maximum ${importRequestLimit} links per request.`,
    })
  }

  const importData = parseValidated(ImportDataSchema, rawBody)

  const result: ImportResult = {
    success: 0,
    skipped: 0,
    failed: 0,
    successItems: [],
    skippedItems: [],
    failedItems: [],
  }

  const chunkSize = 4
  for (const [batchIndex, batch] of chunk(importData.links, chunkSize).entries()) {
    const offset = batchIndex * chunkSize
    const prepared = await Promise.all(
      batch.map(async (linkData, chunkIndex) => {
        const index = offset + chunkIndex

        if (reservedSlugs.includes(linkData.slug.toLowerCase()))
          return { index, linkData, reserved: true }
        try {
          assertProxyPermission(event, linkData)
          const slug = normalizeSlug(event, linkData.slug)
          const now = Math.floor(Date.now() / 1000)
          const domain = linkData.domain ? normalizeDomain(linkData.domain) : undefined
          const link = {
            ...linkData,
            id: linkData.id || nanoid(10)(),
            slug,
            ...(domain ? { domain } : {}),
            createdAt: linkData.createdAt ?? now,
            updatedAt: linkData.updatedAt ?? now,
          }
          if (link.password) link.password = await normalizeLinkPasswordForStorage(link.password)
          return { index, linkData, link }
        } catch (error) {
          return { index, linkData, error }
        }
      }),
    )

    const writable = prepared.filter((item) => 'link' in item)
    const writeResults = await createLinks(
      event,
      writable.map((item) => item.link!),
    )
    let writeIndex = 0
    for (const item of prepared) {
      if ('reserved' in item) {
        result.skipped++
        result.skippedItems.push({
          index: item.index,
          slug: item.linkData.slug,
          url: item.linkData.url,
          reason: 'Reserved slug',
        })
        continue
      }
      if ('error' in item) {
        result.failed++
        result.failedItems.push({
          index: item.index,
          slug: item.linkData.slug,
          url: item.linkData.url,
          reason: describeImportError(item.error),
        })
        continue
      }

      const writeResult = writeResults[writeIndex++]!
      if ('error' in writeResult) {
        result.failed++
        result.failedItems.push({
          index: item.index,
          slug: item.link.slug,
          url: item.linkData.url,
          reason: describeImportError(writeResult.error),
        })
      } else if (!writeResult.created) {
        result.skippedItems.push({
          index: item.index,
          slug: item.link.slug,
          url: item.linkData.url,
        })
        result.skipped++
      } else {
        result.successItems.push({
          index: item.index,
          slug: item.link.slug,
          url: item.linkData.url,
        })
        result.success++
      }
    }
  }

  setResponseHeader(event, 'Cache-Control', 'no-store')

  return result
})
