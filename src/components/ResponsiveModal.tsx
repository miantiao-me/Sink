import type { ReactElement, ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import {
  Sheet,
  SheetClose,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@/components/ui/sheet'
import { useMediaQuery } from '@/hooks/use-media-query'
import { cn } from '@/lib/utils'

export interface ResponsiveModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  contentClass?: string
  preventClose?: boolean
  trigger?: ReactElement
  footer?: ReactNode
  children: ReactNode
}

export function ResponsiveModal({
  open,
  onOpenChange,
  title,
  description,
  contentClass,
  preventClose = false,
  trigger,
  footer,
  children,
}: ResponsiveModalProps) {
  const { t } = useTranslation()
  const isDesktop = useMediaQuery('(min-width: 640px)', true)

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && preventClose) return
    onOpenChange(nextOpen)
  }

  if (isDesktop) {
    return (
      <Dialog open={open} onOpenChange={handleOpenChange}>
        {trigger ? <DialogTrigger render={trigger} /> : null}
        <DialogContent
          className={cn(
            'max-h-[calc(100svh-2rem)] max-w-[calc(100svw-2rem)] grid-rows-[auto_minmax(0,1fr)_auto] overscroll-contain md:max-w-lg rtl:**:data-[slot=dialog-close]:right-auto rtl:**:data-[slot=dialog-close]:left-4',
            contentClass,
          )}
          showCloseButton={!preventClose}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription className={cn(!description && 'sr-only')}>
              {description || title}
            </DialogDescription>
          </DialogHeader>
          <div className="-mx-3 -my-1 min-w-0 overflow-y-auto overscroll-contain px-3 py-1">
            {children}
          </div>
          {footer ? <DialogFooter className="*:min-w-24">{footer}</DialogFooter> : null}
        </DialogContent>
      </Dialog>
    )
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      {trigger ? <SheetTrigger render={trigger} /> : null}
      <SheetContent
        side="bottom"
        showCloseButton={!preventClose}
        className="max-h-[calc(100svh-env(safe-area-inset-top))] overscroll-contain rounded-t-xl pb-[env(safe-area-inset-bottom)] rtl:**:data-[slot=sheet-close]:right-auto rtl:**:data-[slot=sheet-close]:left-4"
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription className={cn(!description && 'sr-only')}>
            {description || title}
          </SheetDescription>
        </SheetHeader>
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain px-4 py-1">
          {children}
        </div>
        {footer ? (
          <SheetFooter>{footer}</SheetFooter>
        ) : (
          <SheetFooter>
            <SheetClose
              render={
                <Button type="button" variant="secondary" disabled={preventClose}>
                  {t('common.close')}
                </Button>
              }
            />
          </SheetFooter>
        )}
      </SheetContent>
    </Sheet>
  )
}
