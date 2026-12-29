import { FunnelPlus, FunnelX } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'

interface Props {
  label: string
  onSelect: (exclude: boolean) => void
  highlighted?: boolean
}

export function MetricFilterActions({ label, onSelect, highlighted }: Props) {
  const { t } = useTranslation()
  return (
    <span
      className={cn(
        'relative inline-flex shrink-0 items-center motion-safe:transition-opacity motion-safe:duration-150 motion-safe:ease-out',
        !highlighted &&
          'pointer-fine:pointer-events-none pointer-fine:opacity-0 group-hover/metric:pointer-events-auto group-hover/metric:opacity-100 group-focus-within/metric:pointer-events-auto group-focus-within/metric:opacity-100',
      )}
    >
      {(['only', 'exclude'] as const).map((action) => {
        const exclude = action === 'exclude'
        const Icon = exclude ? FunnelX : FunnelPlus
        const title = t('dashboard.' + action)
        return (
          <Tooltip key={action}>
            <TooltipTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={title + ' ' + label}
                  onClick={() => onSelect(exclude)}
                >
                  <Icon aria-hidden="true" />
                </Button>
              }
            />
            <TooltipContent>{title}</TooltipContent>
          </Tooltip>
        )
      })}
    </span>
  )
}
