import { Check, ChevronsUpDown, Plus } from 'lucide-react'

import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { Translator } from '~/lib/i18n'
import { type InstanceProfile, setActiveInstanceId } from '~/lib/storage'
import { getDisplayHost } from '~/lib/url'

interface InstanceSwitcherProps {
  instances: InstanceProfile[]
  activeInstance: InstanceProfile | null
  t: Translator
  onOpenSettings: () => void
}

export function InstanceSwitcher({
  instances,
  activeInstance,
  t,
  onOpenSettings,
}: InstanceSwitcherProps) {
  if (!activeInstance) return null

  const label = getDisplayHost(activeInstance.origin)

  if (instances.length <= 1) {
    return (
      <span
        className="max-w-40 min-w-0 truncate border-s ps-2 font-mono text-xs text-muted-foreground"
        title={activeInstance.origin}
      >
        {label}
      </span>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="ghost"
            size="xs"
            aria-label={t('popup.instance_switch')}
            className="max-w-[170px] min-w-0 shrink gap-1 font-mono text-xs text-muted-foreground"
          />
        }
      >
        <span dir="ltr" className="truncate">
          {label}
        </span>
        <ChevronsUpDown className="size-3 shrink-0 opacity-60" aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="max-w-[calc(100vw-2rem)] min-w-48">
        {instances.map((item) => (
          <DropdownMenuItem
            key={item.id}
            onClick={() => {
              void setActiveInstanceId(item.id)
            }}
          >
            <Check
              className={
                item.id === activeInstance.id ? 'size-3.5 opacity-100' : 'size-3.5 opacity-0'
              }
              aria-hidden="true"
            />
            <span dir="ltr" className="truncate font-mono text-xs">
              {getDisplayHost(item.origin)}
            </span>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onOpenSettings}>
          <Plus className="size-3.5" aria-hidden="true" />
          <span>{t('options.instances.add')}</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
