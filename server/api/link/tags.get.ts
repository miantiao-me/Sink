import { defineHandler, defineRouteMeta } from 'nitro'

import { listTags } from '../../utils/link-store'

defineRouteMeta({
  openAPI: {
    description: 'List tags currently used by links',
    security: [{ bearerAuth: [] }],
  },
})

export default defineHandler(async (event) => await listTags(event))
