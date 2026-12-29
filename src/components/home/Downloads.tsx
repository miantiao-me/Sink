import {
  SiAndroid,
  SiApple,
  SiFirefoxbrowser,
  SiGooglechrome,
} from '@icons-pack/react-simple-icons'
import { ArrowUpRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { siteContainerClassName } from '@/components/home/SiteChrome'

const clients = [
  {
    platform: 'iOS',
    store: 'App Store',
    icon: SiApple,
    href: 'https://sink.cool/ios',
    testFlight: 'https://sink.cool/testflight',
  },
  { platform: 'Android', store: 'Google Play', icon: SiAndroid, href: 'https://sink.cool/android' },
  {
    platform: 'Chrome, Edge, Arc',
    store: 'Chrome Web Store',
    icon: SiGooglechrome,
    href: 'https://sink.cool/chrome',
  },
  {
    platform: 'Firefox',
    store: 'Firefox Add-ons',
    icon: SiFirefoxbrowser,
    href: 'https://sink.cool/firefox',
  },
]

const downloadLinkClass =
  'group flex items-center transition-colors duration-150 ease-out hover:bg-background focus-visible:bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset motion-reduce:transition-none'

export function HomeDownloads() {
  const { t } = useTranslation()

  return (
    <section
      id="downloads"
      aria-labelledby="downloads-title"
      className="relative scroll-mt-[calc(4rem+env(safe-area-inset-top))]"
    >
      <div className={siteContainerClassName}>
        <div className="flex flex-col items-start px-4 pt-4 pb-1 sm:flex-row sm:items-center sm:justify-between sm:gap-6 sm:px-6 sm:py-3">
          <h2
            id="downloads-title"
            className="text-lg font-semibold tracking-tight text-balance sm:shrink-0"
          >
            {t('home.downloads.platforms')}
          </h2>
          <a
            href="https://groups.google.com/g/sink-android-testers"
            target="_blank"
            rel="noopener noreferrer"
            id="android-testers"
            className="inline-flex min-h-11 items-center gap-1 text-sm text-pretty text-muted-foreground underline-offset-4 hover:text-foreground hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-right"
          >
            {t('home.downloads.android_testers')}
            <ArrowUpRight className="size-3.5 shrink-0" aria-hidden="true" />
          </a>
        </div>
        <div className="grid grid-cols-2 gap-px border-t border-border/75 bg-border/75 lg:grid-cols-4">
          {clients.map(({ platform, store, icon: Icon, href, testFlight }) => (
            <div key={href} className="flex bg-sidebar">
              <a
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                aria-describedby={platform === 'Android' ? 'android-testers' : undefined}
                className={`${downloadLinkClass} flex-1 gap-2 px-2 py-3 not-last:pr-0 min-[360px]:px-4 sm:gap-4 sm:p-6`}
              >
                <Icon className="size-4 shrink-0 min-[360px]:size-5 sm:size-6" aria-hidden="true" />
                <span className="flex flex-col gap-0.5">
                  <span className="text-sm font-medium tracking-tight">{platform}</span>
                  <span className="text-xs text-muted-foreground">{store}</span>
                </span>
                {!testFlight && (
                  <ArrowUpRight
                    aria-hidden="true"
                    className="ml-auto hidden size-4 shrink-0 text-muted-foreground group-hover:text-foreground motion-safe:transition-transform motion-safe:duration-150 motion-safe:ease-out motion-safe:group-hover:translate-x-0.5 motion-safe:group-hover:-translate-y-0.5 sm:block"
                  />
                )}
              </a>
              {testFlight && (
                <a
                  href={testFlight}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="iOS TestFlight"
                  className={`${downloadLinkClass} gap-1 pr-2 pl-1 text-xs font-medium text-muted-foreground underline-offset-4 hover:text-foreground hover:underline max-sm:underline min-[360px]:pr-3 sm:px-4`}
                >
                  TestFlight
                  <ArrowUpRight className="hidden size-3.5 sm:block" aria-hidden="true" />
                </a>
              )}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
