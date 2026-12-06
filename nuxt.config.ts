import { randomBytes } from 'node:crypto'
import process from 'node:process'
import tailwindcss from '@tailwindcss/vite'
import { currentLocales } from './i18n/i18n'

// Paths of the pages in `app/pages/(dashboard)/`, which `server/middleware/4.not-found.ts` reads
// through `#dashboard-pages` so the page files stay the only list of dashboard routes.
let dashboardPagePaths: string[] = []

// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  ssr: false,
  modules: [
    '@nuxtjs/color-mode',
    '@nuxtjs/i18n',
    '@nuxt/eslint',
    '@pinia/nuxt',
    'shadcn-nuxt',
  ],
  css: ['@/assets/css/tailwind.css'],
  runtimeConfig: {
    siteToken: process.env.NUXT_SITE_TOKEN || randomBytes(32).toString('base64url'),
    cfAccessTeamDomain: '',
    cfAccessAud: '',
    adminEmails: '',
    redirectStatusCode: '301',
    linkCacheTtl: 60,
    redirectWithQuery: false,
    redirectNoStore: false,
    // Deprecated NUXT_HOME_URL alias; kept so pre-public deployments keep redirecting `/`.
    homeURL: '',
    cfAccountId: '',
    cfApiToken: '',
    dataset: 'sink',
    aiModel: '@cf/qwen/qwen3-30b-a3b-fp8',
    aiPrompt: `You are a URL shortening assistant, please shorten the URL provided by the user into a SLUG. The SLUG information should be derived from the URL and page content (if provided). Do not make any assumptions beyond the given information. A SLUG is human-readable and should not exceed three words and can be validated using regular expressions {slugRegex} . Only the best one is returned, the format must be JSON reference {"slug": "example-slug"}`,
    aiOgPrompt: `You are an OpenGraph metadata assistant. Please summarize the page content provided by the user into a perfect title and description for an OpenGraph preview. Do not make any assumptions beyond the given information. Only the best one is returned, the format must be JSON reference {"title": "Example Title", "description": "Example description that summarizes the page accurately."}`,
    caseSensitive: false,
    importRequestLimit: 100,
    listQueryLimit: 500,
    disableBotAccessLog: false,
    disableAutoBackup: false,
    disableOg: false,
    expiredLinkRetentionDays: '',
    notFoundRedirect: '',
    safeBrowsingDoh: '', // Set to DoH URL to enable auto-detection, e.g. https://family.cloudflare-dns.com/dns-query
    webhookUrl: '',
    webhookSecret: '',
    public: {
      previewMode: '',
      slugDefaultLength: '6',
      kvBatchLimit: '50',
      maxUrlLength: '16384',
      homeURL: process.env.NUXT_HOME_URL || '',
      domains: '',
      linkProxyEnabled: false,
      // Origin that serves the dashboard, for example https://dash.example.com. When set, that
      // host serves the dashboard from its root plus `/api/**` and `/_docs/**`, and resolves no
      // short links; every other host resolves short links only. Empty means one host serves
      // everything, with the dashboard under `/dashboard`. See shared/utils/host-surface.ts.
      dashboardURL: '',
    },
  },
  routeRules: {
    '/api/**': {
      cors: process.env.NUXT_API_CORS === 'true',
    },
    '/_docs/**': {
      headers: { 'X-Robots-Tag': 'noindex, follow' },
    },
    '/sphere.bin': {
      headers: { 'Cache-Control': 'public, max-age=0, must-revalidate' },
    },
    '/*.json': {
      headers: { 'Cache-Control': 'public, max-age=2592000, immutable' },
    },
    '/*.geojson': {
      headers: { 'Cache-Control': 'public, max-age=2592000, immutable' },
    },
  },
  experimental: {
    enforceModuleCompatibility: true,
  },
  typescript: {
    tsConfig: {
      compilerOptions: {
        types: ['vite/client'],
      },
    },
  },
  compatibilityDate: '2026-07-13',
  hooks: {
    'pages:resolved': (pages) => {
      dashboardPagePaths = pages
        .filter(page => page.file?.includes('/pages/(dashboard)/'))
        .map(page => page.path)
    },
  },
  nitro: {
    virtual: {
      '#dashboard-pages': () => `export default ${JSON.stringify(dashboardPagePaths)}`,
    },
    preset: import.meta.env.CF_PAGES !== '1' ? 'cloudflare-module' : undefined,
    experimental: {
      openAPI: true,
    },
    timing: true,
    openAPI: {
      production: 'runtime',
      meta: {
        title: 'Sink API',
        description: 'A Simple / Speedy / Secure Link Shortener with Analytics, 100% run on Cloudflare.\n\n[Return to this Sink instance](/) · [Read the documentation](https://docs.sink.cool)',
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
  },
  vite: {
    plugins: [
      tailwindcss(),
    ],
    optimizeDeps: {
      include: [
        '@internationalized/date',
        '@lucide/vue',
        '@number-flow/vue',
        '@tanstack/vue-form',
        '@unovis/vue',
        '@vue/devtools-core',
        '@vue/devtools-kit',
        '@vueuse/core',
        'class-variance-authority',
        'clsx',
        'd3-geo',
        'd3-scale',
        'nanoid',
        'qr-code-styling', // CJS
        'reka-ui',
        'reka-ui/date',
        'tailwind-merge',
        'twgl.js',
        'vaul-vue',
        'virtua/vue',
        'vue-sonner',
        'vue3-simple-icons',
        'zod',
      ],
    },
  },
  eslint: {
    config: {
      standalone: false,
    },
  },
  i18n: {
    locales: currentLocales,
    compilation: {
      strictMessage: false,
      escapeHtml: true,
    },
    strategy: 'no_prefix',
    detectBrowserLanguage: {
      useCookie: true,
      cookieKey: 'sink_i18n_redirected',
      redirectOn: 'root',
    },
    baseUrl: '/',
    defaultLocale: 'en-US',
  },
  shadcn: {
    prefix: '',
  },
})
