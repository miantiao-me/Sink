import { fileURLToPath } from 'node:url'

import { defineConfig } from 'vite-plus'

const rootUiDir = fileURLToPath(new URL('../src/components/ui', import.meta.url))
const rootUtilsFile = fileURLToPath(new URL('../src/lib/utils.ts', import.meta.url))
const rootSharedDir = fileURLToPath(new URL('../shared', import.meta.url))
const extensionSrcDir = fileURLToPath(new URL('./src', import.meta.url))

// Used exclusively by Vite+ (`vp lint`, `vp fmt`, `vp check`, `vp test`);
// WXT manages extension bundling through `wxt.config.ts`.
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
  lint: {
    ignorePatterns: ['.wxt/**', '.output/**', 'public/**'],
    plugins: ['react', 'promise', 'import', 'jsx-a11y', 'vitest'],
    categories: {
      correctness: 'error',
    },
    rules: {
      'import/no-cycle': 'error',
      'typescript/return-await': 'error',
      'vitest/valid-expect': ['error', { maxArgs: 2 }],
    },
    options: {
      typeAware: true,
      typeCheck: true,
      denyWarnings: true,
      reportUnusedDisableDirectives: 'error',
    },
  },
  fmt: {
    ignorePatterns: ['.wxt/**', '.output/**', 'public/**'],
    singleQuote: true,
    semi: false,
    sortImports: true,
    sortTailwindcss: {
      stylesheet: '../src/styles/globals.css',
    },
  },
})
