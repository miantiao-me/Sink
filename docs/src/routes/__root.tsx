import type { ReactNode } from 'react'
import { createRootRoute, HeadContent, Outlet, Scripts, useLocation } from '@tanstack/react-router'
import { RootProvider } from 'fumadocs-ui/provider/tanstack'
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
        content: 'A Simple, Speedy, Secure, and Serverless Link Shortener with Analytics, Running Entirely on Cloudflare.',
      },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', href: 'https://sink.cool/favicon.ico', sizes: 'any' },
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
