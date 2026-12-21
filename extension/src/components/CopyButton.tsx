import { Check, Copy, X } from 'lucide-react'
import { type ComponentProps, useCallback, useEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { copyTextToClipboard } from '~/lib/clipboard'

type CopyState = 'idle' | 'copied' | 'failed'

// Module-level tracker ensures VoiceOver announces repeated identical copy
// confirmations by alternating a trailing non-breaking space.
let lastAnnouncement = ''

export interface CopyButtonProps extends Omit<
  ComponentProps<typeof Button>,
  'onClick' | 'type' | 'children'
> {
  text: string
  label?: string
  copiedLabel: string
  failedLabel: string
  ariaLabel: string
  onCopied?: (ok: boolean) => void
}

export function CopyButton({
  text,
  label,
  copiedLabel,
  failedLabel,
  ariaLabel,
  onCopied,
  variant = 'outline',
  size = 'sm',
  className,
  ...props
}: CopyButtonProps) {
  const [state, setState] = useState<CopyState>('idle')
  const [announcement, setAnnouncement] = useState('')
  const timerRef = useRef<number | undefined>(undefined)

  useEffect(() => {
    return () => {
      if (timerRef.current !== undefined) window.clearTimeout(timerRef.current)
    }
  }, [])

  const handleCopy = useCallback(async () => {
    if (timerRef.current !== undefined) window.clearTimeout(timerRef.current)
    const ok = await copyTextToClipboard(text)
    setState(ok ? 'copied' : 'failed')

    let message = ok ? copiedLabel : failedLabel
    if (message === lastAnnouncement) message += '\u00A0'
    lastAnnouncement = message
    setAnnouncement('')
    requestAnimationFrame(() => setAnnouncement(message))

    onCopied?.(ok)
    timerRef.current = window.setTimeout(() => {
      setState('idle')
      setAnnouncement('')
    }, 1800)
  }, [text, copiedLabel, failedLabel, onCopied])

  const iconOnly = !label
  const activeText = iconOnly
    ? undefined
    : state === 'copied'
      ? copiedLabel
      : state === 'failed'
        ? failedLabel
        : label
  const resolvedAriaLabel = iconOnly
    ? state === 'copied'
      ? copiedLabel
      : state === 'failed'
        ? failedLabel
        : ariaLabel
    : undefined

  return (
    <span className="inline-flex items-center">
      <Button
        type="button"
        variant={variant}
        size={size}
        aria-label={resolvedAriaLabel}
        data-copied={state === 'copied' ? '' : undefined}
        data-failed={state === 'failed' ? '' : undefined}
        className={cn(
          'transition-[transform,background-color,color,border-color] active:scale-[0.96]',
          className,
        )}
        onClick={() => {
          void handleCopy()
        }}
        {...props}
      >
        <span
          className="relative inline-flex size-4 items-center justify-center"
          aria-hidden="true"
        >
          <Copy
            className={cn(
              'size-3.5 transition-[opacity,transform,filter] duration-200 ease-[cubic-bezier(0.2,0,0,1)]',
              state === 'idle'
                ? 'scale-100 opacity-100 blur-none'
                : 'scale-25 opacity-0 blur-[4px]',
            )}
          />
          <Check
            className={cn(
              'absolute size-3.5 text-success transition-[opacity,transform,filter] duration-200 ease-[cubic-bezier(0.2,0,0,1)]',
              state === 'copied'
                ? 'scale-100 opacity-100 blur-none'
                : 'scale-25 opacity-0 blur-[4px]',
            )}
          />
          <X
            className={cn(
              'absolute size-3.5 text-destructive transition-[opacity,transform,filter] duration-200 ease-[cubic-bezier(0.2,0,0,1)]',
              state === 'failed'
                ? 'scale-100 opacity-100 blur-none'
                : 'scale-25 opacity-0 blur-[4px]',
            )}
          />
        </span>
        {activeText ? <span>{activeText}</span> : null}
      </Button>
      <output className="sr-only">{announcement}</output>
    </span>
  )
}
