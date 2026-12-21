import {
  AreaChart,
  FileJson,
  Globe,
  Hourglass,
  Languages,
  Link2,
  Paintbrush,
  QrCode,
  ServerOff,
  Share2,
  Smartphone,
  Sparkles,
} from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { siteContainerClassName } from '@/components/home/SiteChrome'

export function HomeFeatures() {
  const { t } = useTranslation()

  const features = [
    {
      title: t('home.features.url_shortening.title'),
      description: t('home.features.url_shortening.description'),
      icon: Link2,
    },
    {
      title: t('home.features.analytics.title'),
      description: t('home.features.analytics.description'),
      icon: AreaChart,
    },
    {
      title: t('home.features.serverless.title'),
      description: t('home.features.serverless.description'),
      icon: ServerOff,
    },
    {
      title: t('home.features.customizable_slug.title'),
      description: t('home.features.customizable_slug.description'),
      icon: Paintbrush,
    },
    {
      title: t('home.features.ai_slug.title'),
      description: t('home.features.ai_slug.description'),
      icon: Sparkles,
    },
    {
      title: t('home.features.link_expiration.title'),
      description: t('home.features.link_expiration.description'),
      icon: Hourglass,
    },
    {
      title: t('home.features.device_routing.title'),
      description: t('home.features.device_routing.description'),
      icon: Smartphone,
    },
    {
      title: t('home.features.og_preview.title'),
      description: t('home.features.og_preview.description'),
      icon: Share2,
    },
    {
      title: t('home.features.realtime_analytics.title'),
      description: t('home.features.realtime_analytics.description'),
      icon: Globe,
    },
    {
      title: t('home.features.qr_code.title'),
      description: t('home.features.qr_code.description'),
      icon: QrCode,
    },
    {
      title: t('home.features.import_export.title'),
      description: t('home.features.import_export.description'),
      icon: FileJson,
    },
    {
      title: t('home.features.multi_language.title'),
      description: t('home.features.multi_language.description'),
      icon: Languages,
    },
  ]

  return (
    <section className="relative w-full">
      <div className={`${siteContainerClassName} px-4 sm:px-3`}>
        <div className="flex flex-col items-center gap-1.5 px-4 py-8 text-center sm:px-6 md:py-10">
          <h2 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
            {t('home.features.title')}
          </h2>
          <p className="max-w-xl text-sm text-pretty text-muted-foreground">
            {t('home.features.subtitle')}
          </p>
        </div>

        <div className="grid gap-px border-t border-border/75 bg-border/75 sm:grid-cols-2 lg:grid-cols-3">
          {features.map((item, index) => {
            const Icon = item.icon
            return (
              <div
                key={item.title}
                className="flex flex-col gap-3 bg-sidebar p-6 transition-colors hover:bg-background"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] text-muted-foreground/70 tabular-nums">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-sm font-medium text-foreground">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
                    {item.description}
                  </p>
                </div>
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
