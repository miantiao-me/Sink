import { defineHandler, defineRouteMeta } from 'nitro'
import { createError } from 'nitro/h3'

import { listOwners } from '../../utils/link-store'
import { isAdmin } from '../../utils/ownership'

defineRouteMeta({
  openAPI: {
    description: 'List distinct link owners with counts, including unassigned links. Admin only.',
    security: [{ bearerAuth: [] }],
  },
})

export default defineHandler(async (event) => {
  if (!isAdmin(event)) throw createError({ status: 403, statusText: 'Forbidden' })

  return await listOwners(event)
})
