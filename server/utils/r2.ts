import { createError } from 'nitro/h3'

import { toErrorMessage } from '#shared/utils/error'

export function getR2Bucket(env?: Cloudflare.Env): R2Bucket | null {
  return env?.R2 ?? null
}

export function requireR2Bucket(env: Cloudflare.Env): R2Bucket {
  if (!env.R2) {
    throw createError({
      status: 503,
      statusText: 'R2 binding not configured',
    })
  }

  return env.R2
}

/**
 * Deletes all uploaded R2 assets stored under `images/<slug>/`.
 * Failures are logged rather than thrown so deleting the authoritative link record never rolls back.
 */
export async function deleteLinkAssets(
  env: Cloudflare.Env | undefined,
  slugs: Iterable<string>,
): Promise<void> {
  const r2 = getR2Bucket(env)
  if (!r2) return

  for (const slug of new Set(slugs)) {
    const prefix = `images/${slug}/`
    let cursor: string | undefined
    try {
      do {
        const listed = await r2.list({ prefix, cursor })
        const keys = listed.objects.map((object) => object.key)
        if (keys.length) await r2.delete(keys)
        cursor = listed.truncated ? listed.cursor : undefined
      } while (cursor)
    } catch (error) {
      console.error({
        event: 'link_assets.delete.failed',
        prefix,
        error: toErrorMessage(error),
      })
    }
  }
}
