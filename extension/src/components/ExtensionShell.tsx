import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { type ReactNode, useEffect, useState } from 'react'
import { Toaster } from 'sonner'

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
  const resolvedTheme = useThemeSync(preferences.theme)
  const locale = resolveLocale(preferences.locale)

  useEffect(() => {
    document.documentElement.lang = locale
  }, [locale])

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delay={250}>
        {children}
        <Toaster
          theme={resolvedTheme}
          position="bottom-center"
          toastOptions={{ className: 'text-xs' }}
        />
      </TooltipProvider>
    </QueryClientProvider>
  )
}
