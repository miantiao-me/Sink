import NumberFlow from '@number-flow/react'
import { GitFork, Star } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { siteContainerClassName } from '@/components/home/SiteChrome'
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
    <section className="relative w-full">
      <div className={siteContainerClassName}>
        <div className="flex flex-col items-center gap-1.5 px-4 py-8 text-center sm:px-6 md:py-10">
          <h2 className="text-xl font-semibold tracking-tight text-balance sm:text-2xl">
            {t('home.stats.title')}
          </h2>
          <p className="max-w-xl text-sm text-pretty text-muted-foreground">
            {t('home.stats.subtitle')}
          </p>
        </div>

        <div className="grid gap-px border-t border-border/75 bg-border/75 sm:grid-cols-2">
          {metrics.map((metric) => {
            const Icon = metric.icon
            return (
              <div
                key={metric.key}
                className="flex flex-col gap-3 bg-sidebar px-6 py-6 transition-colors hover:bg-background sm:px-8 sm:py-8"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium text-muted-foreground">{metric.label}</span>
                  <Icon aria-hidden="true" className="size-4 text-muted-foreground" />
                </div>
                <NumberFlow
                  className="block font-mono text-3xl font-semibold tracking-tight tabular-nums sm:text-4xl rtl:text-right"
                  value={metric.value}
                  locales={getFormatLocale(i18n.language)}
                />
              </div>
            )
          })}
        </div>
      </div>
    </section>
  )
}
