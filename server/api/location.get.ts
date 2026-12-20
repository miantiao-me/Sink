import { defineHandler, defineRouteMeta } from 'nitro'

import { getCloudflareContext } from '../utils/bindings'

defineRouteMeta({
  openAPI: {
    description: 'Get the location of the user',
    responses: {
      200: {
        description: 'The location of the user',
      },
    },
  },
})

export default defineHandler((event) => {
  const cf = getCloudflareContext(event)?.cf
  return {
    latitude: cf?.latitude,
    longitude: cf?.longitude,
  }
})
