import { applyD1Migrations } from 'cloudflare:test'
import { env } from 'cloudflare:workers'
import { beforeAll } from 'vitest'

beforeAll(async () => {
  // Analytics SQL only runs remotely. Exercise the Worker path without querying a real account.
  env.ANALYTICS_SQL = {
    async query() {
      return { data: [], rows: 0, statistics: { elapsed_ms: 0, rows_read: 0, bytes_read: 0 } }
    },
  }
  await applyD1Migrations(env.DB, env.TEST_MIGRATIONS)
})
