import { DirectionProvider } from '@base-ui/react/direction-provider'
import { QueryClientProvider } from '@tanstack/react-query'
import { createRootRoute, HeadContent, Link, Outlet, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { useEffect } from 'react'
import { I18nextProvider, useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import { AppToaster } from '@/components/AppToaster'
import { HomeLayout } from '@/components/HomeLayout'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { TooltipProvider } from '@/components/ui/tooltip'
import {
  applyDocumentLocale,
  DEFAULT_LOCALE,
  detectInitialLocale,
  getLocaleDirection,
  i18n,
  LOCALE_COOKIE_KEY,
  setAppLocale,
  SUPPORTED_LOCALES,
} from '@/lib/i18n'
import { getQueryClient } from '@/lib/query-client'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'
import { useThemeStore } from '@/stores/useThemeStore'

import appCss from '@/styles/globals.css?url'

const SUPPORTED_LOCALE_CODES_JSON = JSON.stringify(SUPPORTED_LOCALES.map((item) => item.code))
const RTL_LOCALE_CODES_JSON = JSON.stringify(
  SUPPORTED_LOCALES.filter((item) => getLocaleDirection(item.code) === 'rtl').map(
    (item) => item.code,
  ),
)

// Runs synchronously before first paint to prevent dark-mode and en-US-to-locale flashes.
const INITIAL_PAINT_SCRIPT = `(function(){try{var d=document.documentElement;var p=localStorage.getItem('sink-theme')||'system';var dk=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);if(dk){d.classList.add('dark');}var codes=${SUPPORTED_LOCALE_CODES_JSON};var def=${JSON.stringify(DEFAULT_LOCALE)};function m(c){if(!c)return;var n=c.trim().replace(/_/g,'-');if(codes.indexOf(n)!==-1)return n;var l=n.toLowerCase();for(var i=0;i<codes.length;i++){if(codes[i].toLowerCase()===l)return codes[i];}if(l.indexOf('zh-hant')===0||l.indexOf('zh-tw')===0||l.indexOf('zh-hk')===0)return 'zh-TW';if(l.indexOf('zh')===0)return 'zh-CN';var pre=l.split('-')[0]+'-';for(var j=0;j<codes.length;j++){if(codes[j].toLowerCase().indexOf(pre)===0)return codes[j];}}var ck=document.cookie.split('; ').find(function(e){return e.indexOf(${JSON.stringify(`${LOCALE_COOKIE_KEY}=`)})===0;});var target=ck?m(decodeURIComponent(ck.slice(${LOCALE_COOKIE_KEY.length + 1}))):undefined;if(!target){var langs=navigator.languages&&navigator.languages.length?navigator.languages:[navigator.language];for(var k=0;k<langs.length;k++){target=m(langs[k]);if(target)break;}}if(target&&target!==def){d.lang=target;if(${RTL_LOCALE_CODES_JSON}.indexOf(target)!==-1){d.dir='rtl';}d.setAttribute('data-i18n-pending','1');setTimeout(function(){d.removeAttribute('data-i18n-pending');},4000);}}catch(e){}})();`

export const Route = createRootRoute({
  ssr: true,
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1, viewport-fit=cover' },
      { title: `${APP_CONFIG.title} - Link Shortener with Analytics` },
      { name: 'description', content: APP_CONFIG.description },
      { name: 'theme-color', content: '#ffffff' },
      { property: 'og:type', content: 'website' },
      { property: 'og:title', content: APP_CONFIG.title },
      { property: 'og:site_name', content: APP_CONFIG.title },
      { property: 'og:description', content: APP_CONFIG.description },
      { property: 'og:image', content: APP_CONFIG.image },
      { name: 'twitter:card', content: 'summary_large_image' },
      { name: 'twitter:title', content: APP_CONFIG.title },
      { name: 'twitter:description', content: APP_CONFIG.description },
      { name: 'twitter:image', content: APP_CONFIG.image },
    ],
    links: [
      { rel: 'stylesheet', href: appCss },
      { rel: 'icon', type: 'image/png', href: '/icon-192.png' },
      { rel: 'apple-touch-icon', href: '/apple-touch-icon.png' },
    ],
  }),
  shellComponent: RootDocument,
  component: RootComponent,
  notFoundComponent: RootNotFound,
})

function RootNotFound() {
  const { t } = useTranslation()

  return (
    <HomeLayout>
      <div className="flex flex-1 items-center justify-center px-4 py-16 sm:px-6">
        <Card className="w-full max-w-sm">
          <CardHeader className="space-y-1">
            <span className="font-mono text-xs text-muted-foreground">404</span>
            <CardTitle>
              <h1 className="text-lg font-semibold tracking-tight">{APP_CONFIG.title}</h1>
            </CardTitle>
            <CardDescription dir="auto" className="rtl:text-right">
              {APP_CONFIG.description}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button nativeButton={false} render={<Link to="/" />}>
              {t('layouts.links.home_aria_label')}
            </Button>
            <Button variant="outline" nativeButton={false} render={<Link to="/dashboard/links" />}>
              {t('dashboard.title')}
            </Button>
          </CardContent>
        </Card>
      </div>
    </HomeLayout>
  )
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" dir="ltr" suppressHydrationWarning>
      <head>
        <HeadContent />
        <script dangerouslySetInnerHTML={{ __html: INITIAL_PAINT_SCRIPT }} />
      </head>
      <body className="bg-background font-sans text-foreground antialiased">
        {children}
        <Scripts />
      </body>
    </html>
  )
}

function LocaleDirectionProvider({ children }: { children: ReactNode }) {
  const { i18n: instance } = useTranslation()
  return (
    <DirectionProvider direction={getLocaleDirection(instance.language)}>
      {children}
    </DirectionProvider>
  )
}

function RootComponent() {
  const queryClient = getQueryClient()

  useEffect(() => {
    const cleanupTheme = useThemeStore.getState().initTheme()
    const reveal = () => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          document.documentElement.removeAttribute('data-i18n-pending')
        })
      })
    }
    const initialLocale = detectInitialLocale()
    if (initialLocale !== i18n.language) void setAppLocale(initialLocale).finally(reveal)
    else {
      applyDocumentLocale(initialLocale)
      reveal()
    }
    void useRuntimeConfigStore.getState().loadConfig()
    return cleanupTheme
  }, [])

  return (
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <LocaleDirectionProvider>
          <TooltipProvider>
            <Outlet />
            <AppToaster />
          </TooltipProvider>
        </LocaleDirectionProvider>
      </I18nextProvider>
    </QueryClientProvider>
  )
}
