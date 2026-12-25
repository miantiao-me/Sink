import {
  CircleCheckIcon,
  InfoIcon,
  LoaderCircle,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import type { CSSProperties } from 'react'
import { Toaster } from 'sonner'

import { FEEDBACK_DURATION } from '#shared/config/feedback'
import { useThemeStore } from '@/stores/useThemeStore'

export function AppToaster() {
  const theme = useThemeStore((state) => state.resolved)

  return (
    <Toaster
      position="top-center"
      duration={FEEDBACK_DURATION.success}
      theme={theme}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <LoaderCircle className="size-4 motion-safe:animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
        } as CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: 'cn-toast',
        },
      }}
    />
  )
}
