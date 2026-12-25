import { fileURLToPath } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'

const rootUiDir = fileURLToPath(new URL('../src/components/ui', import.meta.url))
const rootUtilsFile = fileURLToPath(new URL('../src/lib/utils.ts', import.meta.url))
const rootSharedDir = fileURLToPath(new URL('../shared', import.meta.url))

const OPTIONAL_HOST_ORIGINS = ['https://*/*', 'http://localhost/*', 'http://127.0.0.1/*']

export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-react'],
  alias: {
    '#shared': rootSharedDir,
  },
  hooks: {
    // Place specific `@/` prefixes ahead of WXT's default `@` -> `extension/src`
    // alias so reused root Base UI primitives resolve `@/lib/utils` and siblings.
    'config:resolved': (wxt) => {
      wxt.config.alias = {
        '@/components/ui': rootUiDir,
        '@/components/charts': fileURLToPath(new URL('../src/components/charts', import.meta.url)),
        '@/lib/utils': rootUtilsFile,
        ...wxt.config.alias,
      }
    },
  },
  manifest: ({ browser, manifestVersion }) => ({
    name: '__MSG_extName__',
    description: '__MSG_extDescription__',
    default_locale: 'en',
    permissions: ['activeTab', 'contextMenus', 'notifications', 'scripting', 'storage'],
    ...(manifestVersion === 3
      ? { optional_host_permissions: OPTIONAL_HOST_ORIGINS }
      : { optional_permissions: OPTIONAL_HOST_ORIGINS }),
    ...(browser === 'firefox'
      ? {
          browser_specific_settings: {
            gecko: {
              id: 'extension@sink.cool',
              strict_min_version: '128.0',
              // Firefox requires explicit data collection disclosure for new add-ons.
              data_collection_permissions: {
                required: ['none'],
              },
            },
          },
        }
      : {}),
    commands: {
      'quick-shorten': {
        suggested_key: {
          default: 'Alt+Shift+S',
          mac: 'Alt+Shift+S',
        },
        description: '__MSG_commandQuickShorten__',
      },
      'open-sidepanel': {
        suggested_key: {
          default: 'Alt+Shift+L',
          mac: 'Alt+Shift+L',
        },
        description: '__MSG_commandOpenSidepanel__',
      },
    },
  }),
  vite: () => ({
    resolve: {
      dedupe: ['react', 'react-dom'],
    },
    plugins: [tailwindcss()],
  }),
})
