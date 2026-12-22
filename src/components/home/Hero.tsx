import { SiGithub, SiX } from '@icons-pack/react-simple-icons'
import { Link } from '@tanstack/react-router'
import { ArrowRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import heroUrl from '@/assets/images/hero.svg?url'
import { Button } from '@/components/ui/button'

export function HomeHero() {
  const { t } = useTranslation()

  return (
    <section className="flex flex-col items-center gap-10 py-4 lg:flex-row lg:justify-between lg:py-8">
      <div className="flex max-w-lg flex-col items-center text-center lg:items-start lg:text-start">
        <a
          href={APP_CONFIG.twitter}
          target="_blank"
          rel="noopener noreferrer"
          title={t('home.twitter.follow')}
          className="mb-6 inline-flex w-fit items-center gap-2 rounded-full border bg-card px-2.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <SiX aria-hidden="true" className="size-3 text-foreground" />
          <span>{t('home.twitter.follow')}</span>
          <ArrowRight aria-hidden="true" className="size-3 rtl:rotate-180" />
        </a>

        <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-4xl lg:text-5xl">
          {APP_CONFIG.title}
        </h1>
        <p
          dir="auto"
          className="mt-4 text-base text-pretty text-muted-foreground sm:text-lg rtl:lg:text-right"
        >
          {APP_CONFIG.description}
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-2.5 lg:justify-start">
          <Button nativeButton={false} render={<Link to="/dashboard/links" />}>
            <span>{t('dashboard.title')}</span>
            <ArrowRight aria-hidden="true" className="size-4 rtl:rotate-180" />
          </Button>
          <Button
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
        className="hidden aspect-square w-80 max-w-full shrink-0 bg-transparent md:block lg:w-[400px]"
        alt="Link sharing illustration"
      />
    </section>
  )
}
