import { fileURLToPath } from 'node:url'

import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { fumadocsMdx } from 'fumadocs-mdx/vite'
import { defineConfig } from 'vite-plus'

export default defineConfig({
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  plugins: [
    fumadocsMdx({
      macro: {
        include: ['src/lib/source.ts'],
      },
    }),
    tailwindcss(),
    tanstackStart({
      prerender: {
        enabled: true,
        crawlLinks: true,
        autoSubfolderIndex: true,
        filter: ({ path }) => !path.includes('#'),
      },
      pages: [
        { path: '/' },
        { path: '/zh-CN' },
        {
          path: '/404',
          prerender: { enabled: true, autoSubfolderIndex: false, outputPath: '/404.html' },
        },
        {
          path: '/sitemap.xml',
          prerender: { enabled: true, autoSubfolderIndex: false, outputPath: '/sitemap.xml' },
        },
        {
          path: '/api/search',
          prerender: { enabled: true, autoSubfolderIndex: false, outputPath: '/api/search' },
        },
      ],
    }),
    viteReact(),
  ],
})
