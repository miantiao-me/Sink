import { AnimatePresence, domAnimation, LazyMotion, m } from 'motion/react'
import { useTranslation } from 'react-i18next'

import { getFlag } from '#shared/utils/flag'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useRealtimeLogs } from '@/hooks/use-realtime-logs'
import { shortTime } from '@/lib/time'
import { cn } from '@/lib/utils'

export interface RealtimeLogsProps {
  className?: string
}

export function RealtimeLogs({ className }: RealtimeLogsProps) {
  const { t, i18n } = useTranslation()
  const { logs, loading, error, hasSnapshot, isPaused, retry } = useRealtimeLogs()

  return (
    <section className={cn('lg:w-72', className)} aria-label={t('nav.realtime')}>
      {error && !logs.length ? (
        <div
          className="flex h-full items-center justify-center text-sm text-destructive"
          role="alert"
        >
          {t('dashboard.realtime.events_error')}
          <Button type="button" variant="link" className="text-destructive" onClick={retry}>
            {t('common.try_again')}
          </Button>
        </div>
      ) : loading && !hasSnapshot ? (
        <output aria-busy="true" className="block h-full overflow-hidden">
          <span className="sr-only">{t('dashboard.loading')}</span>
          <div aria-hidden="true" className="flex h-full flex-col gap-2 overflow-hidden p-2">
            {Array.from({ length: 5 }, (_, index) => (
              <div
                key={index}
                className="relative mx-auto my-1 w-full shrink-0 rounded-lg border border-border bg-card p-2 shadow-sm"
              >
                <div className="flex items-center gap-2">
                  <Skeleton className="size-10 shrink-0 rounded-md" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <Skeleton className="h-4 min-w-0 flex-1" />
                      <Skeleton className="h-3 w-10 shrink-0" />
                    </div>
                    <Skeleton className="h-3 w-2/3" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </output>
      ) : !logs.length ? (
        <output className="flex h-full items-center justify-center text-sm text-muted-foreground">
          {t('dashboard.no_data')}
        </output>
      ) : (
        <div className="flex h-full min-h-0 flex-col">
          {error ? (
            <div className="flex items-center justify-center text-sm text-destructive" role="alert">
              {t('dashboard.realtime.events_error')}
              <Button type="button" variant="link" className="text-destructive" onClick={retry}>
                {t('common.try_again')}
              </Button>
            </div>
          ) : null}
          <LazyMotion features={domAnimation}>
            <div
              className="min-h-0 flex-1 space-y-2 overflow-y-auto p-1"
              role="log"
              aria-live={isPaused ? 'off' : 'polite'}
              aria-relevant="additions"
            >
              <AnimatePresence initial={false}>
                {logs.map((item) => (
                  <m.div
                    key={item.id}
                    layout
                    initial={{ opacity: 0, y: -12, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.95 }}
                    transition={{ duration: 0.2 }}
                    className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-card/95 p-2.5 shadow-xs backdrop-blur-sm"
                  >
                    <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-lg">
                      {getFlag(item.country || '') || '🌐'}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 items-center justify-between gap-2">
                        <span dir="ltr" className="truncate text-sm font-medium rtl:text-right">
                          {item.slug}
                        </span>
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                          {shortTime(item.timestamp, i18n.language)}
                        </span>
                      </div>
                      <p className="truncate text-xs text-muted-foreground">
                        {[item.os, item.browser].filter(Boolean).join(' ') ||
                          item.city ||
                          item.country ||
                          '-'}
                      </p>
                    </div>
                  </m.div>
                ))}
              </AnimatePresence>
            </div>
          </LazyMotion>
        </div>
      )}
    </section>
  )
}
