import type { ReactNode } from 'react'

import { cn } from '@/lib/utils'
import type { Translator } from '~/lib/i18n'
import type { InstanceProfile } from '~/lib/storage'

import { InstanceSwitcher } from './InstanceSwitcher'

interface ExtensionHeaderProps {
  title: string
  instances: InstanceProfile[]
  activeInstance: InstanceProfile | null
  t: Translator
  onOpenSettings: () => void
  actions: ReactNode
  sticky?: boolean
}

export function ExtensionHeader({
  title,
  instances,
  activeInstance,
  t,
  onOpenSettings,
  actions,
  sticky = false,
}: ExtensionHeaderProps) {
  return (
    <header
      className={cn(
        'flex items-center justify-between gap-2 border-b border-border px-3 py-2',
        sticky && 'sticky top-0 z-10 bg-background/95 backdrop-blur-xs',
      )}
    >
      <div className="flex min-w-0 items-center gap-2">
        <img src="/icon/32.png" alt="" className="size-5 shrink-0 rounded-sm" />
        <span className="shrink-0 font-heading text-sm font-semibold tracking-tight">{title}</span>
        <InstanceSwitcher
          instances={instances}
          activeInstance={activeInstance}
          t={t}
          onOpenSettings={onOpenSettings}
        />
      </div>
      <div className="flex shrink-0 items-center gap-1">{actions}</div>
    </header>
  )
}
