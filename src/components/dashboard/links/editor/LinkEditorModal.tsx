import { LoaderCircle } from 'lucide-react'
import type { ReactElement } from 'react'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ResponsiveModal } from '@/components/ResponsiveModal'
import { Button } from '@/components/ui/button'
import { useLinksStore } from '@/stores/useLinksStore'
import type { DashboardLink } from '@/types/dashboard-links'

import { DiscardChangesDialog } from './DiscardChangesDialog'
import { LinkEditorForm } from './LinkEditorForm'

export interface LinkEditorModalProps {
  open?: boolean
  onOpenChange?: (open: boolean) => void
  link?: Partial<DashboardLink>
  /** Opens the create form prefilled with this link's settings. */
  duplicateOf?: DashboardLink
  trigger?: ReactElement
}

export function LinkEditorModal({
  open: controlledOpen,
  onOpenChange: controlledOnOpenChange,
  link = {},
  duplicateOf,
  trigger,
}: LinkEditorModalProps) {
  const { t } = useTranslation()
  const notifyLinkUpdate = useLinksStore((state) => state.notifyLinkUpdate)
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false)
  const isControlled = controlledOpen !== undefined
  const open = isControlled ? controlledOpen : uncontrolledOpen

  const setOpen = (nextOpen: boolean) => {
    if (!isControlled) setUncontrolledOpen(nextOpen)
    controlledOnOpenChange?.(nextOpen)
  }

  const isEdit = Boolean(link.id)
  const title = isEdit ? t('links.edit') : duplicateOf ? t('links.duplicate') : t('links.create')
  const formId = `link-editor-${useId()}`
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isDirty, setIsDirty] = useState(false)
  const [discardDialogOpen, setDiscardDialogOpen] = useState(false)
  const [sessionKey, setSessionKey] = useState(0)

  useEffect(() => {
    if (!open || !isDirty) return
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      event.returnValue = ''
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [open, isDirty])

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && isSubmitting) return
    if (!nextOpen && isDirty) {
      setDiscardDialogOpen(true)
      return
    }
    if (nextOpen) {
      setIsDirty(false)
      setSessionKey((k) => k + 1)
    }
    setOpen(nextOpen)
  }

  const handleSuccess = (savedLink: DashboardLink) => {
    setIsDirty(false)
    setOpen(false)
    notifyLinkUpdate(savedLink, isEdit ? 'edit' : 'create')
  }

  return (
    <>
      <ResponsiveModal
        open={open}
        onOpenChange={handleOpenChange}
        title={title}
        preventClose={isSubmitting}
        trigger={
          isEdit || duplicateOf ? undefined : (trigger ?? <Button>{t('links.create')}</Button>)
        }
        footer={
          <>
            <Button
              type="button"
              variant="secondary"
              className="w-full sm:w-auto"
              disabled={isSubmitting}
              onClick={() => handleOpenChange(false)}
            >
              {t('common.close')}
            </Button>
            <Button
              type="submit"
              form={formId}
              disabled={isSubmitting || (isEdit && !isDirty)}
              aria-busy={isSubmitting}
              className="w-full sm:w-auto"
            >
              {isSubmitting ? (
                <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" />
              ) : null}
              {t('common.save')}
            </Button>
          </>
        }
      >
        {open ? (
          <LinkEditorForm
            key={`${link.id ?? 'new'}-${sessionKey}`}
            link={link}
            duplicateOf={duplicateOf}
            isEdit={isEdit}
            formId={formId}
            onSuccess={handleSuccess}
            onDirtyChange={setIsDirty}
            onSubmittingChange={setIsSubmitting}
          />
        ) : null}
      </ResponsiveModal>

      <DiscardChangesDialog
        open={discardDialogOpen}
        onOpenChange={setDiscardDialogOpen}
        onConfirm={() => {
          setIsDirty(false)
          setOpen(false)
        }}
      />
    </>
  )
}
