import { useQuery } from '@tanstack/react-query'
import { lazy, Suspense } from 'react'

import type { Link } from '#shared/schemas/link'
import { parseConfiguredDomains } from '#shared/utils/domain'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { formatSinkError, queryLinkBySlug } from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import type { InstanceProfile } from '~/lib/storage'

const EditLinkForm = lazy(() =>
  import('./EditLinkForm').then(({ EditLinkForm }) => ({ default: EditLinkForm })),
)

export interface EditLinkDialogProps {
  open: boolean
  instance: InstanceProfile
  slug: string | null
  t: Translator
  onOpenChange: (open: boolean) => void
  onSaved: (updated: Link) => void
}

export function EditLinkDialog({
  open,
  instance,
  slug,
  t,
  onOpenChange,
  onSaved,
}: EditLinkDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-1.5rem)] w-[calc(100%-1.5rem)] max-w-[400px] gap-3 overflow-y-auto p-4 sm:max-w-[400px]">
        <DialogHeader className="min-h-8 min-w-0 justify-center pr-9">
          <DialogTitle className="truncate font-mono text-sm">
            {slug ? t('edit.title', { slug }) : ''}
          </DialogTitle>
        </DialogHeader>

        {open && slug ? (
          <EditLinkContent
            key={JSON.stringify([instance.id, instance.origin, slug])}
            instance={instance}
            slug={slug}
            t={t}
            onCancel={() => onOpenChange(false)}
            onSaved={(updated) => {
              onSaved(updated)
              onOpenChange(false)
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  )
}

function EditLinkContent({
  instance,
  slug,
  t,
  onCancel,
  onSaved,
}: Omit<EditLinkDialogProps, 'open' | 'onOpenChange' | 'slug'> & {
  slug: string
  onCancel: () => void
}) {
  const query = useQuery({
    queryKey: ['ext-link-edit', instance.id, instance.origin, slug],
    queryFn: ({ signal }) => queryLinkBySlug(instance, slug, signal),
    gcTime: 0,
    refetchOnMount: 'always',
    refetchOnReconnect: false,
  })

  if (query.isError)
    return (
      <Alert variant="destructive">
        <AlertDescription className="text-xs">{formatSinkError(query.error, t)}</AlertDescription>
      </Alert>
    )
  const loading = (
    <div className="flex flex-col gap-3" aria-busy="true">
      <span className="sr-only">{t('edit.loading')}</span>
      <div className="flex flex-col gap-1">
        <Skeleton className="h-5 w-24" />
        <Skeleton className="h-9 w-full" />
      </div>
      {parseConfiguredDomains(instance.cachedConfig?.domains).length > 0 && <OptionSkeleton />}
      <OptionSkeleton comment />
      <OptionSkeleton />
      <div className="grid grid-cols-2 gap-2 max-[359px]:grid-cols-1">
        <OptionSkeleton />
        <OptionSkeleton />
      </div>
      <div className="flex justify-end gap-2">
        <Skeleton className="h-8 w-20" />
        <Skeleton className="h-8 w-16" />
      </div>
    </div>
  )
  if (query.isPending || !query.isFetchedAfterMount) return loading

  return (
    <Suspense fallback={loading}>
      <EditLinkForm
        instance={instance}
        link={query.data}
        t={t}
        onCancel={onCancel}
        onSaved={onSaved}
      />
    </Suspense>
  )
}

function OptionSkeleton({ comment = false }: { comment?: boolean }) {
  return (
    <div className="flex flex-col gap-1">
      <Skeleton className={comment ? 'h-5 w-16' : 'h-4 w-16'} />
      <Skeleton className="h-8 w-full" />
    </div>
  )
}
