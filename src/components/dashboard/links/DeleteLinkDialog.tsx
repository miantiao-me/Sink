import { Loader2 } from 'lucide-react'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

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
import { apiFetch } from '@/lib/api'
import { useLinksStore } from '@/stores/useLinksStore'
import type { DashboardLink } from '@/types/dashboard-links'

export interface DeleteLinkDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  link: DashboardLink
}

export function DeleteLinkDialog({ open, onOpenChange, link }: DeleteLinkDialogProps) {
  const { t } = useTranslation()
  const notifyLinkUpdate = useLinksStore((state) => state.notifyLinkUpdate)
  const [deleting, setDeleting] = useState(false)
  const [deleteAssets, setDeleteAssets] = useState(false)
  const checkboxId = useId()

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && deleting) return
    if (nextOpen) setDeleteAssets(false)
    onOpenChange(nextOpen)
  }

  const handleDelete = async () => {
    if (deleting) return
    setDeleting(true)
    try {
      await apiFetch('/api/link/delete', {
        method: 'POST',
        body: {
          slug: link.slug,
          deleteAssets,
        },
      })
      onOpenChange(false)
      toast(t('links.delete_success'))
      notifyLinkUpdate(link, 'delete')
    } catch (error) {
      console.error(error)
      toast.error(t('links.delete_failed'))
    } finally {
      setDeleting(false)
    }
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t('links.dialogs.delete.title', { slug: link.slug })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t('links.dialogs.delete.description', { slug: link.slug })}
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
            disabled={deleting}
            aria-busy={deleting}
            onClick={() => {
              void handleDelete()
            }}
          >
            {deleting ? <Loader2 className="motion-safe:animate-spin" aria-hidden="true" /> : null}
            {t('links.dialogs.delete.action')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
