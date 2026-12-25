import { createRootRoute, HeadContent, Outlet, Scripts, useLocation } from '@tanstack/react-router'
import { RootProvider } from 'fumadocs-ui/provider/tanstack'
import type { ReactNode } from 'react'

import { StaticSearchDialog } from '@/components/SearchDialog'
import { i18nUI } from '@/lib/i18n'
import { DEFAULT_DESCRIPTION, getLocaleFromPathname } from '@/lib/seo'

import appCss from '@/styles/app.css?url'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: 'Sink Documentation' },
      {
        name: 'description',
        content: DEFAULT_DESCRIPTION,
      },
      { name: 'theme-color', content: '#ffffff', media: '(prefers-color-scheme: light)' },
      { name: 'theme-color', content: '#0a0a0a', media: '(prefers-color-scheme: dark)' },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: '/favicon.ico', sizes: '16x16 32x32 48x48' },
      { rel: 'icon', type: 'image/svg+xml', sizes: 'any', href: '/favicon.svg' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
    ],
  }),
  shellComponent: RootDocument,
  component: RootComponent,
})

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
