import { createRootRoute, HeadContent, Outlet, Scripts, useLocation } from '@tanstack/react-router'
import { RootProvider } from 'fumadocs-ui/provider/tanstack'
import type { ReactNode } from 'react'

import { StaticSearchDialog } from '@/components/SearchDialog'
import { i18nUI } from '@/lib/i18n'

import appCss from '@/styles/app.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Sink Documentation' },
      {
        name: 'description',
        content:
          'A Simple, Speedy, Secure, and Serverless Link Shortener with Analytics, Running Entirely on Cloudflare.',
      },
      { name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)' },
      { name: 'theme-color', content: '#0a0a0a', media: '(prefers-color-scheme: dark)' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/svg+xml', href: '/favicon.svg' },
      { rel: 'icon', href: '/favicon.ico', sizes: 'any' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
    ],
  }),
  shellComponent: RootDocument,
  component: RootComponent,
})

function getLocaleFromPathname(pathname: string): 'zh-CN' | 'en' {
  return pathname === '/zh-CN' || pathname.startsWith('/zh-CN/') ? 'zh-CN' : 'en'
}

function RootDocument({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  const locale = getLocaleFromPathname(pathname)

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body className="flex min-h-screen flex-col">
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function RootComponent() {
  const { pathname } = useLocation()
  const locale = getLocaleFromPathname(pathname)

  return (
    <RootProvider
      i18n={i18nUI.provider(locale)}
      search={{
        SearchDialog: StaticSearchDialog,
      }}
    >
      <Outlet />
    </RootProvider>
  )
}
