import type { ComponentProps } from 'react'

import { SelectTrigger } from '@/components/ui/select'
import { TabsList } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'

export interface CompactTabsListProps extends ComponentProps<typeof TabsList> {
  size?: 'sm' | 'xs'
}

/**
 * Extension-scoped compact `TabsList` wrapper.
 * Overrides the primitive's `group-data-horizontal/tabs:h-9` rule with a matching
 * modifier so Tailwind v4 cascade doesn't discard the smaller height.
 */
export function CompactTabsList({ size = 'sm', className, ...props }: CompactTabsListProps) {
  return (
    <TabsList
      className={cn(
        size === 'xs' ? 'group-data-horizontal/tabs:h-6 p-0.5' : 'group-data-horizontal/tabs:h-7',
        className,
      )}
      {...props}
    />
  )
}

/**
 * Extension-scoped compact `SelectTrigger` wrapper.
 * Matches the primitive's `data-[size=sm]:h-8` modifier to apply a 28px trigger height.
 */
export function CompactSelectTrigger({
  size = 'sm',
  className,
  ...props
}: ComponentProps<typeof SelectTrigger>) {
  return (
    <SelectTrigger size={size} className={cn('text-xs data-[size=sm]:h-7', className)} {...props} />
  )
}
