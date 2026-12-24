import { LoaderCircle } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { toast } from '#shared/utils/browser-toast'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { deleteLinks } from '@/lib/delete-links'
import { useLinksStore } from '@/stores/useLinksStore'
import type { DashboardLink } from '@/types/dashboard-links'

type DeleteLinkDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
} & ({ link: DashboardLink } | { slugs: string[]; onDeleted: (deleted: string[]) => void })

export function DeleteLinkDialog(props: DeleteLinkDialogProps) {
  const { t } = useTranslation()
  const notifyLinkUpdate = useLinksStore((state) => state.notifyLinkUpdate)
  const [completed, setCompleted] = useState<number | null>(null)
  const [deleteAssets, setDeleteAssets] = useState(false)
  const checkboxId = useId()
  const deleting = completed !== null
  const single = 'link' in props
  const slugs = single ? [props.link.slug] : props.slugs
  const count = slugs.length

  function close() {
    setDeleteAssets(false)
    props.onOpenChange(false)
  }

  async function handleDelete() {
    if (deleting || !count) return
    setCompleted(0)
    try {
      const deleted = await deleteLinks(slugs, deleteAssets, setCompleted)
      if (single) {
        if (!deleted.length) {
          toast.error(t('links.delete_failed'))
          return
        }
        close()
        toast.success(t('links.delete_success'))
        notifyLinkUpdate(props.link, 'delete')
        return
      }

      if (deleted.length) props.onDeleted(deleted)
      const failed = count - deleted.length
      if (failed) toast.error(t('links.batch.delete_partial', { deleted: deleted.length, failed }))
      else toast.success(t('links.batch.delete_success', { count }))
      close()
    } finally {
      setCompleted(null)
    }
  }

  return (
    <AlertDialog
      open={props.open}
      onOpenChange={(open) => {
        if (!open && !deleting) close()
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {single
              ? t('links.dialogs.delete.title', { slug: props.link.slug })
              : t('links.batch.delete_title', { count })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {single
              ? t('links.dialogs.delete.description', { slug: props.link.slug })
              : t('links.batch.delete_description', { count })}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex items-center gap-2 py-1">
          <Checkbox
            id={checkboxId}
            checked={deleteAssets}
            disabled={deleting}
            onCheckedChange={(checked) => setDeleteAssets(checked === true)}
          />
          <Label htmlFor={checkboxId} className="cursor-pointer font-normal">
            {t('links.dialogs.delete.delete_assets')}
          </Label>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={deleting}>{t('common.cancel')}</AlertDialogCancel>
          <Button
            type="button"
            variant="destructive"
            disabled={deleting || !count}
            aria-busy={deleting}
            onClick={() => {
              void handleDelete()
            }}
          >
            {deleting ? (
              <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" />
            ) : null}
            {single
              ? t('links.dialogs.delete.action')
              : deleting
                ? t('links.batch.deleting', { completed, total: count })
                : t('links.batch.delete_confirm', { count })}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
