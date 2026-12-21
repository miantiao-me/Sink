import { Link } from '@tanstack/react-router'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import { siteContainerClassName } from '@/components/home/SiteChrome'
import { Button } from '@/components/ui/button'

export function HomeCta() {
  const { t } = useTranslation()

  return (
    <section className="relative w-full">
      <div className={`${siteContainerClassName} px-4 sm:px-3`}>
        <div className="flex flex-col items-center gap-5 bg-background/70 px-6 py-12 text-center md:py-16">
          <div className="max-w-xl space-y-2">
            <h2 className="text-2xl font-semibold tracking-tight text-balance sm:text-3xl">
              {t('home.cta.title')}
            </h2>
            <p className="text-sm text-pretty text-muted-foreground sm:text-base">
              {t('home.cta.description')}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Button
              size="lg"
              nativeButton={false}
              render={
                <a
                  href={`${APP_CONFIG.documentation}/deployment/workers`}
                  target="_blank"
                  rel="noopener noreferrer"
                  title={t('home.cta.button')}
                  aria-label={t('home.cta.button')}
                />
              }
            >
              <span>{t('home.cta.button')}</span>
              <ExternalLink aria-hidden="true" className="size-3.5" />
            </Button>

            <Button
              size="lg"
              variant="outline"
              nativeButton={false}
              render={<Link to="/dashboard/links" title={t('dashboard.title')} />}
            >
              <span>{t('dashboard.title')}</span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Button>
          </div>
        </div>
      </div>
    </section>
  )
}
