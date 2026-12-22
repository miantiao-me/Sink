import { defineHandler } from 'nitro'
import { createError, getRouterParam, setHeader } from 'nitro/h3'

import { SlugSchema } from '#shared/schemas/link'

import { requireCloudflareEnv } from '../../utils/bindings'
import { requireR2Bucket } from '../../utils/r2'

const slugValidator = SlugSchema

export default defineHandler(async (event) => {
  const R2 = requireR2Bucket(requireCloudflareEnv(event))
  const key = getRouterParam(event, 'key')

  if (!key) {
    throw createError({ status: 400, statusText: 'Key is required' })
  }

  // Only allow access to images/ path
  if (!key.startsWith('images/')) {
    throw createError({ status: 403, statusText: 'Access denied' })
  }

  // Validate slug in path: images/{slug}/{filename}
  const parts = key.split('/')
  if (parts.length < 3) {
    throw createError({ status: 400, statusText: 'Invalid path format' })
  }

  const slug = parts[1]
  const slugResult = slugValidator.safeParse(slug)
  if (!slugResult.success) {
    throw createError({ status: 400, statusText: 'Invalid slug format' })
  }

  const object = await R2.get(key)

  if (!object) {
    throw createError({ status: 404, statusText: 'Image not found' })
  }

  const contentType = object.httpMetadata?.contentType || 'application/octet-stream'

  setHeader(event, 'Content-Type', contentType)
  setHeader(event, 'Cache-Control', 'public, max-age=31536000, immutable')
  setHeader(event, 'ETag', object.etag)

  return object.body
})
