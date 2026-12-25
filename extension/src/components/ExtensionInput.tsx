import type { ComponentProps } from 'react'

import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

export interface ExtensionInputProps extends ComponentProps<typeof Input> {
  density?: 'default' | 'compact'
}

/**
 * Extension-scoped wrapper around the shared shadcn `Input` primitive.
 * Keeps typography crisp inside narrow extension viewports (320px–396px) where
 * the mobile `text-base md:text-sm` rule would otherwise jump to 16px, and
 * suppresses WebKit's native search cancel icon when a custom clear button is used.
 */
export function ExtensionInput({ density = 'default', className, ...props }: ExtensionInputProps) {
  return (
    <Input
      className={cn(
        density === 'compact' ? 'h-8 text-xs' : 'h-9 text-sm',
        '[&::-webkit-search-cancel-button]:hidden [&::-webkit-search-decoration]:hidden',
        className,
      )}
      {...props}
    />
  )
}
