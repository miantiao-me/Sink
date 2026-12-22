import { definePlugin } from 'nitro'

import { getRuntimeConfigFromEnv } from '../config/runtime'
import { cleanupExpiredLinks } from '../utils/link-cleanup'

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook('cloudflare:scheduled', async (event) => {
    const env = event.env as Cloudflare.Env
    const config = getRuntimeConfigFromEnv(env)
    await cleanupExpiredLinks(env, config.expiredLinkRetentionDays)
  })
})
