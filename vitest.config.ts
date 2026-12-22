import process from 'node:process'
import { fileURLToPath } from 'node:url'

import { cloudflareTest, readD1Migrations } from '@cloudflare/vitest-plugin'
import { loadEnv } from 'vite-plus'
import { configDefaults, defineConfig } from 'vite-plus/test/config'

interface HandledValidationError {
  statusCode?: number
  status?: number
  statusMessage?: string
  statusText?: string
  data?: {
    issues?: unknown[]
    name?: string
    stack?: string
  }
}

function isHandledValidationError(error: unknown): error is HandledValidationError {
  if (typeof error !== 'object' || error === null) return false

  const err = error as HandledValidationError
  const status = err.status ?? err.statusCode
  const statusText = err.statusText ?? err.statusMessage
  const data = err.data
  if (
    status !== 400 ||
    statusText !== 'Validation Error' ||
    typeof data !== 'object' ||
    data === null
  )
    return false

  return (
    Array.isArray(data.issues) &&
    data.name === 'ZodError' &&
    typeof data.stack === 'string' &&
    data.stack.includes('validateData')
  )
}

export default defineConfig(async ({ mode }) => ({
  plugins: [
    cloudflareTest({
      // Keep Workers AI and Analytics SQL offline during tests.
      remoteBindings: false,
      config: './cloudflare.config.ts',
      miniflare: {
        cf: true,
        bindings: {
          TEST_MIGRATIONS: await readD1Migrations('./drizzle'),
        },
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  test: {
    env: loadEnv(mode, process.cwd(), ''),
    exclude: [...configDefaults.exclude, 'app/**', 'docs/**', 'extension/**'],
    globals: true,
    isolate: false,
    maxWorkers: 1,
    setupFiles: ['./tests/setup.ts'],
    testTimeout: 10_000,
    onUnhandledError(error: unknown) {
      return !isHandledValidationError(error)
    },
  },
}))
