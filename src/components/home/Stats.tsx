import NumberFlow from '@number-flow/react'
import { GitFork, Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useGithubStats } from '@/hooks/use-github-stats'
import { getFormatLocale } from '@/lib/i18n'

export function HomeStats() {
  const { t, i18n } = useTranslation()
  const { rawStats } = useGithubStats()

  const metrics = [
    {
      key: 'stars',
      label: t('home.stats.stars'),
      value: rawStats.stars,
      icon: Star,
    },
    {
      key: 'forks',
      label: t('home.stats.forks'),
      value: rawStats.forks,
      icon: GitFork,
    },
  ]

  return (
    <section className="space-y-6">
      <div className="mx-auto max-w-xl space-y-1.5 text-center">
        <h2 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
          {t('home.stats.title')}
        </h2>
        <p className="text-sm text-pretty text-muted-foreground">{t('home.stats.subtitle')}</p>
      </div>

      <div className="mx-auto grid max-w-2xl gap-3 sm:grid-cols-2 lg:gap-4">
        {metrics.map((metric) => {
          const Icon = metric.icon
          return (
            <Card key={metric.key} size="sm">
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  {metric.label}
                </CardTitle>
                <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
              </CardHeader>
              <CardContent>
                <NumberFlow
                  className="block text-2xl font-bold tabular-nums"
                  value={metric.value}
                  locales={getFormatLocale(i18n.language)}
                />
              </CardContent>
            </Card>
          )
        })}
      </div>
    </section>
  )
}
