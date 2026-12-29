import { DirectionProvider } from '@base-ui/react/direction-provider'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react'
import { Toaster } from 'sonner'

import { FEEDBACK_DURATION } from '#shared/config/feedback'
import { getLocaleDirection } from '#shared/config/locales'
import { TooltipProvider } from '@/components/ui/tooltip'
import { resolveLocale } from '~/lib/i18n'
import type { ExtensionPreferences } from '~/lib/storage'
import { useThemeSync } from '~/lib/theme'

interface ExtensionShellProps {
  preferences: ExtensionPreferences
  children: ReactNode
}

export function ExtensionShell({ preferences, children }: ExtensionShellProps) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { retry: false, refetchOnWindowFocus: false, staleTime: 20_000 },
          mutations: { retry: false },
        },
      }),
  )
  const resolvedTheme = useThemeSync(preferences.theme, preferences.chartPalette)
  const locale = resolveLocale(preferences.locale)

  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dir = getLocaleDirection(locale)
  }, [locale])

  return (
    <QueryClientProvider client={queryClient}>
      <DirectionProvider direction={getLocaleDirection(locale)}>
        <TooltipProvider delay={250}>
          {children}
          <Toaster
            position="top-center"
            duration={FEEDBACK_DURATION.success}
            theme={resolvedTheme}
            style={
              {
                '--normal-bg': 'var(--popover)',
                '--normal-text': 'var(--popover-foreground)',
                '--normal-border': 'var(--border)',
                '--border-radius': 'var(--radius)',
              } as CSSProperties
            }
            toastOptions={{ className: 'text-xs' }}
          />
        </TooltipProvider>
      </DirectionProvider>
    </QueryClientProvider>
  )
}
