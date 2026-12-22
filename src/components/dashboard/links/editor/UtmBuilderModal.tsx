import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ResponsiveModal } from '@/components/ResponsiveModal'
import { Button } from '@/components/ui/button'

import { UtmBuilderForm } from './UtmBuilderForm'

export interface UtmBuilderModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  url: string
  idPrefix: string
  onApply: (url: string) => void
}

export function UtmBuilderModal({
  open,
  onOpenChange,
  url,
  idPrefix,
  onApply,
}: UtmBuilderModalProps) {
  const { t } = useTranslation()
  const [canApply, setCanApply] = useState(false)
  const formId = `${idPrefix}-utm-builder`

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) setCanApply(false)
    onOpenChange(nextOpen)
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={handleOpenChange}
      title={t('links.form.utm_builder')}
      description={t('links.form.utm_description')}
      contentClass="md:max-w-xl"
      footer={
        <>
          <Button type="reset" form={formId} variant="ghost" className="mr-auto">
            {t('links.form.utm_clear')}
          </Button>
          <Button type="button" variant="secondary" onClick={() => handleOpenChange(false)}>
            {t('common.close')}
          </Button>
          <Button type="submit" form={formId} disabled={!canApply}>
            {t('links.form.utm_apply')}
          </Button>
        </>
      }
    >
      {open ? (
        <UtmBuilderForm
          formId={formId}
          url={url}
          onApply={(nextUrl) => {
            onApply(nextUrl)
            handleOpenChange(false)
          }}
          onCanApplyChange={setCanApply}
        />
      ) : null}
    </ResponsiveModal>
  )
}
