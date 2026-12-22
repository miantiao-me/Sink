import { useDirection } from '@base-ui/react/direction-provider'
import { SiGithub, SiTelegram, SiX } from '@icons-pack/react-simple-icons'
import NumberFlow from '@number-flow/react'
import { Link } from '@tanstack/react-router'
import { ExternalLink, Menu, Star } from 'lucide-react'
import type { ReactNode } from 'react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import { SwitchLanguage } from '@/components/SwitchLanguage'
import { SwitchTheme } from '@/components/SwitchTheme'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { useGithubStats } from '@/hooks/use-github-stats'
import { getFormatLocale } from '@/lib/i18n'

export function HomeLayout({ children }: { children: ReactNode }) {
  const { t, i18n } = useTranslation()
  const direction = useDirection()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const { rawStats } = useGithubStats()

  return (
    <div className="flex min-h-svh flex-col overflow-x-clip bg-background text-foreground">
      <a
        href="#main-content"
        className="fixed start-4 top-4 z-50 -translate-y-24 rounded-md bg-background px-4 py-2 text-sm font-medium shadow-lg focus:translate-y-0 focus-visible:ring-2 focus-visible:ring-ring"
      >
        {t('layouts.links.skip_to_content')}
      </a>

      <header className="sticky top-0 z-20 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-5xl items-center justify-between gap-4 px-4 sm:h-16 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Link
              to="/"
              title={APP_CONFIG.title}
              aria-label={t('layouts.links.home_aria_label')}
              className="flex items-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
            >
              <span className="flex size-7 shrink-0 items-center justify-center rounded-full">
                <img
                  src="/sink.png"
                  alt={`${APP_CONFIG.title} Logo`}
                  width={28}
                  height={28}
                  className="size-full rounded-full"
                />
              </span>
              <span className="text-sm font-semibold tracking-tight">{APP_CONFIG.title}</span>
            </Link>

            <Separator
              orientation="vertical"
              className="hidden h-4 sm:block data-vertical:self-center"
            />
            <span className="hidden truncate text-xs text-muted-foreground sm:block">
              {t('sidebar.subtitle')}
            </span>
          </div>

          <div className="hidden items-center gap-1.5 md:flex">
            <Button
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={
                <a
                  href={APP_CONFIG.documentation}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('layouts.links.documentation_aria_label')}
                />
              }
            >
              {t('layouts.links.documentation')}
              <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </Button>

            <Button
              variant="ghost"
              size="sm"
              nativeButton={false}
              render={
                <a
                  href="/_docs/scalar"
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={t('layouts.links.api_reference')}
                />
              }
            >
              {t('layouts.links.api_reference')}
            </Button>

            <Separator orientation="vertical" className="mx-1 h-4 data-vertical:self-center" />

            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={
                <a
                  href={APP_CONFIG.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t('layouts.footer.social.github')}
                  aria-label={t('layouts.links.github_aria_label')}
                />
              }
            >
              <SiGithub className="size-3.5" aria-hidden="true" />
              <Star className="size-3 fill-warning text-warning" aria-hidden="true" />
              <NumberFlow
                className="font-mono text-xs tabular-nums"
                value={rawStats.stars}
                locales={getFormatLocale(i18n.language)}
              />
            </Button>

            <SwitchLanguage />
            <SwitchTheme />
          </div>

          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('layouts.header.toggle_menu_aria_label')}
                  className="md:hidden"
                >
                  <Menu className="size-5" aria-hidden="true" />
                </Button>
              }
            />
            <SheetContent
              side={direction === 'rtl' ? 'left' : 'right'}
              className="overscroll-contain p-0 **:data-[slot=sheet-close]:top-[calc(1rem+env(safe-area-inset-top))] **:data-[slot=sheet-close]:right-2 **:data-[slot=sheet-close]:size-10 md:hidden rtl:**:data-[slot=sheet-close]:right-auto rtl:**:data-[slot=sheet-close]:left-2"
            >
              <SheetHeader className="sr-only">
                <SheetTitle>{t('layouts.header.toggle_menu_aria_label')}</SheetTitle>
                <SheetDescription>{t('layouts.links.resources_aria_label')}</SheetDescription>
              </SheetHeader>

              <div className="flex h-full flex-col gap-6 overflow-y-auto overscroll-contain px-4 pt-[calc(4rem+env(safe-area-inset-top))] pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
                <nav className="flex flex-col gap-1">
                  <Button
                    variant="ghost"
                    className="justify-between"
                    nativeButton={false}
                    render={
                      <a
                        href={APP_CONFIG.documentation}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t('layouts.links.documentation_aria_label')}
                        onClick={() => setMobileMenuOpen(false)}
                      />
                    }
                  >
                    {t('layouts.links.documentation')}
                    <ExternalLink className="size-3.5 text-muted-foreground" aria-hidden="true" />
                  </Button>
                  <Button
                    variant="ghost"
                    className="justify-start"
                    nativeButton={false}
                    render={
                      <a
                        href="/_docs/scalar"
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={t('layouts.links.api_reference')}
                        onClick={() => setMobileMenuOpen(false)}
                      />
                    }
                  >
                    {t('layouts.links.api_reference')}
                  </Button>
                </nav>

                <div className="mt-auto flex flex-col items-stretch gap-3">
                  <Button
                    variant="outline"
                    nativeButton={false}
                    render={
                      <a
                        href={APP_CONFIG.github}
                        target="_blank"
                        rel="noopener noreferrer"
                        title={t('layouts.footer.social.github')}
                        aria-label={t('layouts.links.github_aria_label')}
                      />
                    }
                  >
                    <SiGithub className="size-4" aria-hidden="true" />
                    <Star className="size-3 fill-warning text-warning" aria-hidden="true" />
                    <NumberFlow
                      className="font-mono text-xs tabular-nums"
                      value={rawStats.stars}
                      locales={getFormatLocale(i18n.language)}
                    />
                  </Button>
                  <div className="flex items-center justify-center gap-2">
                    <SwitchLanguage />
                    <SwitchTheme />
                  </div>
                </div>
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </header>

      <main id="main-content" tabIndex={-1} className="flex flex-1 flex-col">
        {children}
      </main>

      <footer className="border-t bg-sidebar/50 py-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto flex max-w-5xl flex-col items-center gap-4 px-4 sm:flex-row sm:justify-between sm:px-6">
          <Link
            to="/"
            title={APP_CONFIG.title}
            aria-label={t('layouts.links.home_aria_label')}
            className="flex items-center gap-2 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className="flex size-6 items-center justify-center rounded-full">
              <img
                src="/sink.png"
                alt={`${APP_CONFIG.title} Logo`}
                width={24}
                height={24}
                loading="lazy"
                className="size-full rounded-full"
              />
            </span>
            <span className="text-sm font-semibold tracking-tight">{APP_CONFIG.title}</span>
          </Link>

          <nav
            aria-label={t('layouts.links.resources_aria_label')}
            className="flex flex-wrap justify-center gap-1"
          >
            {APP_CONFIG.twitter ? (
              <Button
                variant="ghost"
                size="icon-sm"
                nativeButton={false}
                render={
                  <a
                    href={APP_CONFIG.twitter}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t('layouts.footer.social.twitter')}
                    aria-label={t('layouts.footer.social.twitter')}
                  />
                }
              >
                <SiX aria-hidden="true" />
              </Button>
            ) : null}
            {APP_CONFIG.telegram ? (
              <Button
                variant="ghost"
                size="icon-sm"
                nativeButton={false}
                render={
                  <a
                    href={APP_CONFIG.telegram}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t('layouts.footer.social.telegram')}
                    aria-label={t('layouts.footer.social.telegram')}
                  />
                }
              >
                <SiTelegram aria-hidden="true" />
              </Button>
            ) : null}
            {APP_CONFIG.github ? (
              <Button
                variant="ghost"
                size="icon-sm"
                nativeButton={false}
                render={
                  <a
                    href={APP_CONFIG.github}
                    target="_blank"
                    rel="noopener noreferrer"
                    title={t('layouts.footer.social.github')}
                    aria-label={t('layouts.footer.social.github')}
                  />
                }
              >
                <SiGithub aria-hidden="true" />
              </Button>
            ) : null}
          </nav>
        </div>
      </footer>
    </div>
  )
}
