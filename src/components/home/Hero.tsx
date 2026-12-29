import { SiGithub, SiX } from '@icons-pack/react-simple-icons'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import heroUrl from '@/assets/images/hero.svg?url'
import { siteInsetClassName } from '@/components/home/SiteChrome'
import { Button } from '@/components/ui/button'

export function HomeHero() {
  const { t } = useTranslation()

  return (
    <section className="relative w-full">
      <div
        className={`${siteInsetClassName} flex flex-col items-center gap-10 py-12 md:py-16 lg:flex-row lg:justify-between lg:gap-12 lg:px-12 lg:py-20`}
      >
        <div className="flex max-w-lg flex-col items-center text-center lg:items-start lg:text-start">
          <Button
            size="xs"
            variant="outline"
            className="mb-6"
            nativeButton={false}
            render={
              <a
                href={APP_CONFIG.twitter}
                target="_blank"
                rel="nofollow noopener noreferrer"
                aria-label={t('home.twitter.follow')}
              />
            }
          >
            <SiX aria-hidden="true" className="size-3 text-foreground" />
            <span>{t('home.twitter.follow')}</span>
            <ArrowRight aria-hidden="true" className="size-3 rtl:rotate-180" />
          </Button>

          <h1 className="text-4xl leading-none font-semibold tracking-tight text-balance sm:text-5xl lg:text-6xl">
            {APP_CONFIG.title}
          </h1>
          <p className="mt-4 text-base text-pretty text-muted-foreground sm:text-lg">
            {t('home.hero.description')}
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5 lg:justify-start">
            <Button size="lg" nativeButton={false} render={<Link to="/dashboard/links" />}>
              <span>{t('dashboard.title')}</span>
              <ArrowRight aria-hidden="true" className="size-4 rtl:rotate-180" />
            </Button>
            <Button
              size="lg"
              variant="outline"
              nativeButton={false}
              render={
                <a
                  href={APP_CONFIG.github}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t('layouts.footer.social.github')}
                  aria-label={t('home.hero.github_repo')}
                />
              }
            >
              <SiGithub aria-hidden="true" className="size-4" />
              <span>{t('home.hero.github_repo')}</span>
            </Button>
          </div>
        </div>

        <img
          src={heroUrl}
          width={420}
          height={420}
          fetchPriority="high"
          className="hidden aspect-square w-80 max-w-full shrink-0 bg-transparent md:block lg:w-100 dark:brightness-95 dark:contrast-95 dark:hue-rotate-180 dark:invert"
          alt={t('home.hero.description')}
        />
      </div>
    </section>
  )
}
