import { cp, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

import {
  cleanBuildOutputDir,
  getWorkerBundleDir,
  writeAssets,
  writeRootConfig,
  writeWorkerConfig,
} from '@cloudflare/build-output-utils'
import { loadAndParseConfig, WorkerConfigSchema } from '@cloudflare/config'
import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { build, defineConfig } from 'vite-plus'

import {
  getLinkCheckWorkerConfig,
  LINK_CHECK_WORKER_OUTPUT,
  loadDeployEnv,
  resolveDeployBindings,
} from './cloudflare.config'
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from './shared/config/locales'

const WORKER_WRAPPER_SOURCE = `import handler, { $DurableObject } from './index.mjs'

export { $DurableObject }

export default {
  ...handler,
  fetch(request, env, ctx) {
    const url = new URL(request.url)
    if (url.pathname === '/') {
      const homeURL = env.SINK_HOME_URL || env.NITRO_HOME_URL || env.NUXT_PUBLIC_HOME_URL || env.NUXT_HOME_URL
      if (homeURL)
        return new Response(null, { status: 302, headers: { Location: homeURL } })
    }
    return handler.fetch(request, env, ctx)
  },
  async scheduled(controller, env, ctx) {
    const pending = []
    const wrappedCtx = {
      waitUntil(promise) {
        pending.push(promise)
        ctx?.waitUntil?.(promise)
      },
      passThroughOnException() {
        ctx?.passThroughOnException?.()
      },
      props: ctx?.props,
    }
    await handler.scheduled?.(controller, env, wrappedCtx)
    await Promise.all(pending)
  },
}
`

const apiCorsEnabled = process.env.SINK_API_CORS === 'true' || process.env.NUXT_API_CORS === 'true'

const devBindings = resolveDeployBindings(loadDeployEnv(), false)

const SHARED_IGNORE_PATTERNS = [
  'drizzle/**',
  'src/components/ui/**',
  'src/components/charts/**',
  'src/components/shimmering-text.tsx',
  'src/routeTree.gen.ts',
  '.output/**',
  '.cloudflare/**',
  '.nitro/**',
  '.tanstack/**',
  'public/**',
  'docs/dist/**',
  'docs/.tanstack/**',
  'docs/.cloudflare/**',
  'docs/.source/**',
  'docs/public/**',
  'docs/src/routeTree.gen.ts',
  'extension/.wxt/**',
  'extension/.output/**',
  'extension/public/**',
  'app/ios/**',
  'app/android/**',
  'app/.expo/**',
  'app/dist/**',
  'app/assets/**',
  'app/src/components/charts/**',
  'app/pnpm-lock.yaml',
]

export default defineConfig({
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
    },
  },
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            codeSplitting: {
              groups: SUPPORTED_LOCALES.filter(({ code }) => code !== DEFAULT_LOCALE).map(
                ({ code }) => ({
                  name: `locale-${code}`,
                  test: (id) => id.replaceAll('\\', '/').includes(`/i18n/locales/${code}/`),
                }),
              ),
            },
          },
        },
      },
    },
    ssr: {
      resolve: {
        noExternal: true,
      },
      optimizeDeps: {
        noDiscovery: false,
        include: [
          'react',
          'react-dom',
          'react-dom/server',
          'react-dom/server.edge',
          'react/jsx-runtime',
          'react/jsx-dev-runtime',
        ],
      },
    },
  },
  plugins: [
    tailwindcss(),
    tanstackStart(),
    nitro({
      preset: 'cloudflare_module',
      serverDir: 'server',
      compatibilityDate: '2026-07-13',
      // Nitro v3's miniflare dev runner currently requires miniflare ^4 while `cf` uses v5.
      deps: {
        paths: {
          miniflare: import.meta.resolve('miniflare-v4'),
        },
      },
      cloudflare: {
        deployConfig: false,
        wrangler: {
          compatibility_date: '2026-07-13',
          compatibility_flags: ['nodejs_compat'],
          d1_databases: [
            {
              binding: 'DB',
              database_name: devBindings.d1Name,
              database_id: devBindings.d1Id,
            },
          ],
          kv_namespaces: [
            {
              binding: 'KV',
              id: devBindings.kvId,
            },
          ],
          r2_buckets: [
            {
              binding: 'R2',
              bucket_name: devBindings.r2Bucket ?? 'sink',
            },
          ],
        },
      },
      alias: {
        '#shared': fileURLToPath(new URL('./shared', import.meta.url)),
      },
      prerender: {
        routes: ['/'],
        crawlLinks: false,
      },
      routeRules: {
        '/dashboard': {
          redirect: '/dashboard/links',
        },
        '/api/**': {
          cors: apiCorsEnabled,
        },
        '/_docs/**': {
          headers: { 'X-Robots-Tag': 'noindex, follow' },
        },
        '/countries.geojson': {
          headers: { 'Cache-Control': 'public, max-age=2592000, immutable' },
        },
      },
      experimental: {
        openAPI: true,
      },
      openAPI: {
        production: 'runtime',
        meta: {
          title: 'Sink API',
          description:
            'A Simple / Speedy / Secure Link Shortener with Analytics, 100% run on Cloudflare.\n\n[Return to this Sink instance](/) · [Read the documentation](https://docs.sink.cool)',
        },
        route: '/_docs/openapi.json',
        ui: {
          scalar: {
            route: '/_docs/scalar',
          },
          swagger: {
            route: '/_docs/swagger',
          },
        },
      },
      hooks: {
        async compiled(nitroApp) {
          // Nitro also invokes `compiled` for dev and the unbundled prerenderer,
          // where `output.serverDir` is not the production Worker bundle directory.
          if (nitroApp.options.dev || nitroApp.options.preset === 'nitro-prerender') return

          const root = nitroApp.options.rootDir
          const workerWrapperPath = resolve(nitroApp.options.output.serverDir, 'worker.mjs')
          await writeFile(workerWrapperPath, WORKER_WRAPPER_SOURCE, 'utf8')

          const buildContext = { isPreview: false, mode: 'production' }
          const { config } = await loadAndParseConfig(
            resolve(root, 'cloudflare.config.ts'),
            buildContext,
          )
          if (!config.worker) return

          await cleanBuildOutputDir(root)
          await writeRootConfig({
            root,
            settings: {
              accountId: config.accountId,
              complianceRegion: config.complianceRegion,
            },
            buildContext,
            producer: { name: 'nitro', version: '3' },
          })
          const bundleDir = getWorkerBundleDir(root)
          await cp(nitroApp.options.output.serverDir, bundleDir, {
            recursive: true,
            filter: (src) => !src.endsWith('wrangler.json'),
          })
          await writeAssets({
            root,
            sourceDirectory: nitroApp.options.output.publicDir,
          })
          await writeWorkerConfig({
            root,
            config: config.worker,
            manifest: {
              type: 'partial',
              mainModule: 'worker.mjs',
              modules: {},
            },
          })

          await build({
            root,
            configFile: false,
            publicDir: false,
            build: {
              outDir: getWorkerBundleDir(root, LINK_CHECK_WORKER_OUTPUT),
              lib: {
                entry: resolve(root, 'server/workers/link-check.ts'),
                formats: ['es'],
                fileName: () => 'worker.mjs',
              },
            },
          })
          await writeWorkerConfig({
            root,
            config: WorkerConfigSchema.parse(getLinkCheckWorkerConfig(config.worker.name)),
            directoryName: LINK_CHECK_WORKER_OUTPUT,
            manifest: {
              type: 'partial',
              mainModule: 'worker.mjs',
              modules: {},
            },
          })
        },
      },
    }),
    viteReact(),
  ],
  lint: {
    ignorePatterns: SHARED_IGNORE_PATTERNS,
    plugins: ['typescript', 'unicorn', 'oxc', 'react', 'promise', 'import', 'vitest'],
    categories: {
      correctness: 'error',
    },
    rules: {
      'import/no-cycle': 'error',
      'typescript/return-await': 'error',
      'vitest/valid-expect': ['error', { maxArgs: 2 }],
      'vitest/require-mock-type-parameters': 'off',
    },
    overrides: [
      {
        files: ['src/**', 'docs/**', 'extension/**'],
        plugins: ['jsx-a11y'],
      },
      {
        files: ['app/**'],
        rules: {
          'react/react-in-jsx-scope': 'off',
          'react/immutability': 'off',
          'react/refs': 'off',
          'react/set-state-in-effect': 'off',
        },
      },
    ],
    options: {
      typeAware: true,
      typeCheck: true,
      denyWarnings: true,
      reportUnusedDisableDirectives: 'error',
    },
  },
  fmt: {
    ignorePatterns: SHARED_IGNORE_PATTERNS,
    singleQuote: true,
    semi: false,
    sortImports: true,
    sortTailwindcss: {
      stylesheet: './src/styles/globals.css',
    },
    overrides: [
      {
        files: ['docs/**'],
        options: {
          sortTailwindcss: {
            stylesheet: './docs/src/styles/app.css',
          },
        },
      },
      {
        files: ['app/**'],
        options: {
          sortTailwindcss: false,
        },
      },
    ],
  },
})
