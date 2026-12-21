import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite-plus'

const rootUiDir = fileURLToPath(new URL('../src/components/ui', import.meta.url))
const rootUtilsFile = fileURLToPath(new URL('../src/lib/utils.ts', import.meta.url))
const rootSharedDir = fileURLToPath(new URL('../shared', import.meta.url))
const extensionSrcDir = fileURLToPath(new URL('./src', import.meta.url))

// Used exclusively by Vite+ (`vp test`); lint and fmt are centralized in the
// root `vite.config.ts`. WXT manages extension bundling through `wxt.config.ts`.
export default defineConfig({
  resolve: {
    alias: [
      { find: /^~\/(.*)$/, replacement: `${extensionSrcDir}/$1` },
      { find: /^@\/components\/ui\/(.*)$/, replacement: `${rootUiDir}/$1` },
      { find: /^@\/lib\/utils$/, replacement: rootUtilsFile },
      { find: /^#shared\/(.*)$/, replacement: `${rootSharedDir}/$1` },
    ],
  },
  test: {
    include: ['tests/**/*.spec.ts'],
  },
})
