import { defineHandler, defineRouteMeta } from 'nitro'

import type { LinkMigrationStatus } from '#shared/schemas/link-migration'

import { readCompletedLinkMigrationMarker } from '../../../services/link-store/migration'
import { requireCloudflareEnv } from '../../../utils/bindings'

defineRouteMeta({
  openAPI: {
    description: 'Get KV to D1 link migration status',
    security: [{ bearerAuth: [] }],
  },
})

export default defineHandler(async (event): Promise<LinkMigrationStatus> => {
  const marker = await readCompletedLinkMigrationMarker(requireCloudflareEnv(event))
  return {
    completed: marker !== null,
    marker,
  }
})
