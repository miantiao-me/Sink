import { definePlugin } from 'nitro'

import { getRuntimeConfigFromEnv } from '../config/runtime'
import { backupLinksToR2 } from '../utils/backup'

export default definePlugin((nitroApp) => {
  nitroApp.hooks.hook('cloudflare:scheduled', async (event) => {
    const env = event.env as Cloudflare.Env
    const config = getRuntimeConfigFromEnv(env)

    if (config.disableAutoBackup) {
      console.info('[backup] Auto backup is disabled by configuration')
      return
    }

    await backupLinksToR2(env)
  })
})
