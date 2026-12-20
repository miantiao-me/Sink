import { defineConfig } from 'cf/config'

export default defineConfig({
  worker: {
    name: 'sink-docs',
    compatibilityDate: '2026-07-13',
    assets: {
      htmlHandling: 'auto-trailing-slash',
      notFoundHandling: '404-page',
    },
  },
})
