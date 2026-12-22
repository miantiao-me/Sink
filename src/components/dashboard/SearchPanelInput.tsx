import { SearchIcon } from 'lucide-react'
import type { ComponentProps } from 'react'

import { cn } from '@/lib/utils'

export interface SearchPanelInputProps extends Omit<ComponentProps<'input'>, 'onChange' | 'size'> {
  value: string
  onValueChange: (value: string) => void
  bordered?: boolean
  size?: 'default' | 'lg'
  containerClassName?: string
}

export function SearchPanelInput({
  value,
  onValueChange,
  bordered = false,
  size = 'default',
  containerClassName,
  className,
  ...props
}: SearchPanelInputProps) {
  return (
    <div
      className={cn(
        'flex shrink-0 items-center gap-2 px-3',
        size === 'lg' ? 'h-11' : 'h-10',
        bordered && 'border-b border-border',
        containerClassName,
      )}
    >
      <SearchIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      <input
        type="text"
        value={value}
        onChange={(event) => onValueChange(event.target.value)}
        autoComplete="off"
        className={cn(
          'flex h-full w-full min-w-0 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50',
          className,
        )}
        {...props}
      />
    </div>
  )
}
