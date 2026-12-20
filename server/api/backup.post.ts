import { defineHandler, defineRouteMeta } from 'nitro'
import { createError } from 'nitro/h3'

import { backupLinksToR2 } from '../utils/backup'
import { requireCloudflareEnv } from '../utils/bindings'
import { isAdmin } from '../utils/ownership'
import { requireR2Bucket } from '../utils/r2'

defineRouteMeta({
  openAPI: {
    description: 'Manually trigger a backup to R2',
    security: [{ bearerAuth: [] }],
  },
})

export default defineHandler(async (event) => {
  if (!isAdmin(event)) throw createError({ status: 403, statusText: 'Forbidden' })

  const env = requireCloudflareEnv(event)
  const result = await backupLinksToR2(env, true)
  if (!result.completed && result.reason === 'migration-incomplete')
    throw createError({ status: 423, statusText: 'Link migration is required' })
  if (!result.completed) requireR2Bucket(env)

  return {
    success: true,
    message: 'Backup completed successfully',
  }
})
