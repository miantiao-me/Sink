import { AnimatePresence, domMax, LazyMotion, m, MotionConfig } from 'motion/react'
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
  const { view, isPaused, retry } = useRealtimeLogs()

  return (
    <section className={cn('lg:w-72', className)} aria-label={t('nav.realtime')}>
      {view.phase === 'error' ? (
        <div
          className="flex h-full items-center justify-center text-sm text-destructive"
          role="alert"
        >
          {t('dashboard.realtime.events_error')}
          <Button type="button" variant="link" className="text-destructive" onClick={retry}>
            {t('common.try_again')}
          </Button>
        </div>
      ) : null}

      {view.phase === 'loading' ? (
        <output aria-busy="true" className="block h-full overflow-hidden">
          <span className="sr-only">{t('dashboard.loading')}</span>
          <div aria-hidden="true" className="flex h-full flex-col gap-2 overflow-hidden p-1">
            {Array.from({ length: 5 }, (_, index) => (
              <div
                key={index}
                className="flex w-full shrink-0 items-center gap-2.5 rounded-lg border border-border bg-card/95 p-2.5 shadow-xs"
              >
                <Skeleton className="size-9 shrink-0 rounded-md" />
                <div className="min-w-0 flex-1">
                  <div className="flex h-5 min-w-0 items-center gap-2">
                    <Skeleton className="h-4 w-1/2 min-w-0" />
                    <Skeleton className="ms-auto h-3 w-10 shrink-0" />
                  </div>
                  <Skeleton className="my-0.5 h-3 w-2/3" />
                </div>
              </div>
            ))}
          </div>
        </output>
      ) : null}

      {view.phase === 'empty' ? (
        <output className="flex h-full items-center justify-center text-sm text-muted-foreground">
          {t('dashboard.no_data')}
        </output>
      ) : null}

      {view.phase === 'ready' ? (
        <div className="flex h-full min-h-0 flex-col">
          {view.refreshError ? (
            <div className="flex items-center justify-center text-sm text-destructive" role="alert">
              {t('dashboard.realtime.events_error')}
              <Button type="button" variant="link" className="text-destructive" onClick={retry}>
                {t('common.try_again')}
              </Button>
            </div>
          ) : null}
          <MotionConfig reducedMotion="user">
            <LazyMotion features={domMax}>
              <div
                className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain p-1 [overflow-anchor:none]"
                role="log"
                aria-live={isPaused ? 'off' : 'polite'}
                aria-relevant="additions"
              >
                <AnimatePresence initial={false}>
                  {view.logs.map((item) => (
                    <m.div
                      key={item.id}
                      layout="position"
                      initial={{ opacity: 0, y: -48 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, scale: 0.95 }}
                      transition={{ duration: 0.32, ease: 'easeOut' }}
                      className="flex w-full items-center gap-2.5 rounded-lg border border-border bg-card/95 p-2.5 shadow-xs backdrop-blur-sm"
                    >
                      <div className="flex size-9 shrink-0 items-center justify-center rounded-md bg-muted text-lg">
                        {getFlag(item.country || '') || '🌐'}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <span dir="ltr" className="truncate font-mono text-sm font-medium">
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
          </MotionConfig>
        </div>
      ) : null}
    </section>
  )
}
