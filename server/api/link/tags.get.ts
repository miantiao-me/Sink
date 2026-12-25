import { defineHandler, defineRouteMeta } from 'nitro'

import { listTags } from '../../services/link-store'

defineRouteMeta({
  openAPI: {
    description: 'List tags currently used by links',
    security: [{ bearerAuth: [] }],
  },
})

export default defineHandler((event) => listTags(event))
