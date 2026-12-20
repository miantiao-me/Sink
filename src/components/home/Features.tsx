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

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'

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
    <section className="space-y-6">
      <div className="mx-auto max-w-xl space-y-1.5 text-center">
        <h2 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
          {t('home.features.title')}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">{t('home.features.subtitle')}</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-4">
        {features.map((item) => {
          const Icon = item.icon
          return (
            <Card key={item.title} size="sm">
              <CardHeader className="flex flex-row items-center justify-between gap-2">
                <CardTitle className="text-sm font-medium">
                  <h3>{item.title}</h3>
                </CardTitle>
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              </CardHeader>
              <CardContent>
                <p className="text-sm text-pretty text-muted-foreground">{item.description}</p>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </section>
  )
}
