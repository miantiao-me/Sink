import { defineHandler, defineRouteMeta } from 'nitro'
import { setResponseHeader } from 'nitro/h3'

import { getRuntimeConfig } from '../config/runtime'

defineRouteMeta({
  openAPI: {
    tags: ['System'],
    description: 'Return public runtime configuration for the frontend application',
    responses: {
      200: {
        description: 'Public instance configuration',
      },
    },
  },
})

export default defineHandler((event) => {
  setResponseHeader(event, 'Cache-Control', 'no-store')
  return getRuntimeConfig(event).public
})
