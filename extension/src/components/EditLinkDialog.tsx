import { useQuery } from '@tanstack/react-query'

import type { Link } from '#shared/schemas/link'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Skeleton } from '@/components/ui/skeleton'
import { formatSinkError, queryLinkBySlug } from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import type { InstanceProfile } from '~/lib/storage'

import { EditLinkForm } from './EditLinkForm'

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
      <DialogContent className="max-w-[360px] p-4 sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm">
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
  if (query.isPending || !query.isFetchedAfterMount)
    return (
      <div className="flex flex-col gap-2.5" aria-busy="true">
        <span className="sr-only">{t('edit.loading')}</span>
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-8 w-full" />
        <Skeleton className="h-8 w-full" />
      </div>
    )
  return (
    <EditLinkForm
      instance={instance}
      link={query.data}
      t={t}
      onCancel={onCancel}
      onSaved={onSaved}
    />
  )
}
