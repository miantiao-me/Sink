import { Link } from '@tanstack/react-router'
import { ArrowRight, ExternalLink } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { APP_CONFIG } from '#shared/config/app'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'

export function HomeCta() {
  const { t } = useTranslation()

  return (
    <section>
      <Card className="mx-auto max-w-3xl">
        <CardContent className="flex flex-col items-center gap-4 py-4 text-center sm:py-6">
          <div className="max-w-xl space-y-1.5">
            <h2 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
              {t('home.cta.title')}
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">{t('home.cta.description')}</p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Button
              nativeButton={false}
              render={
                <a
                  href={`${APP_CONFIG.documentation}/guide/getting-started`}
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
              variant="outline"
              nativeButton={false}
              render={<Link to="/dashboard/links" title={t('dashboard.title')} />}
            >
              <span>{t('dashboard.title')}</span>
              <ArrowRight aria-hidden="true" className="size-3.5 rtl:rotate-180" />
            </Button>
          </div>
        </CardContent>
      </Card>
    </section>
  )
}
