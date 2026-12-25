import { useQuery } from '@tanstack/react-query'
import { LoaderCircle } from 'lucide-react'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { LinkOwner } from '#shared/types/link'
import { toast } from '#shared/utils/browser-toast'
import { ResponsiveModal } from '@/components/ResponsiveModal'
import { Button } from '@/components/ui/button'
import { Field, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { apiFetch } from '@/lib/api'
import { useLinksStore } from '@/stores/useLinksStore'
import type { DashboardLink } from '@/types/dashboard-links'

export interface ReassignOwnerModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  link: DashboardLink
}

interface ReassignOwnerFormProps {
  formId: string
  link: DashboardLink
  saving: boolean
  onSavingChange: (saving: boolean) => void
  onSaved: () => void
}

function ReassignOwnerForm({
  formId,
  link,
  saving,
  onSavingChange,
  onSaved,
}: ReassignOwnerFormProps) {
  const { t } = useTranslation()
  const revision = useLinksStore((state) => state.revision)
  const notifyLinkUpdate = useLinksStore((state) => state.notifyLinkUpdate)
  const [emailInput, setEmailInput] = useState(link.ownerEmail ?? '')
  const inputRef = useRef<HTMLInputElement | null>(null)
  const inputId = `reassign-owner-email-${useId()}`
  const datalistId = `reassign-owner-suggestions-${useId()}`

  const { data: owners = [] } = useQuery({
    queryKey: ['link-owners', revision],
    queryFn: () => apiFetch<LinkOwner[]>('/api/link/owners'),
  })

  const knownOwnerEmails = owners.flatMap((owner) => (owner.email ? [owner.email] : []))

  const handleSubmit = async () => {
    if (saving) return
    onSavingChange(true)
    try {
      const response = await apiFetch<{ slug: string; ownerEmail: string | null }>(
        '/api/link/owner',
        {
          method: 'POST',
          body: {
            slug: link.slug,
            ownerEmail: emailInput.trim() || null,
          },
        },
      )
      onSaved()
      toast.success(t('links.owner.reassign_success'))
      notifyLinkUpdate({ ...link, ownerEmail: response.ownerEmail }, 'edit')
    } catch (error) {
      console.error(error)
      toast.error(t('links.owner.reassign_failed'))
    } finally {
      onSavingChange(false)
    }
  }

  return (
    <form
      id={formId}
      onSubmit={(event) => {
        event.preventDefault()
        void handleSubmit()
      }}
    >
      <Field>
        <div className="flex min-h-6 items-center justify-between gap-2">
          <FieldLabel htmlFor={inputId}>{t('links.owner.email_label')}</FieldLabel>
          {emailInput ? (
            <Button
              type="button"
              variant="ghost"
              size="xs"
              disabled={saving}
              onClick={() => {
                setEmailInput('')
                inputRef.current?.focus()
              }}
            >
              {t('links.owner.clear')}
            </Button>
          ) : null}
        </div>
        <Input
          id={inputId}
          ref={inputRef}
          value={emailInput}
          onChange={(event) => setEmailInput(event.target.value)}
          type="email"
          list={datalistId}
          placeholder={t('links.owner.email_placeholder')}
          disabled={saving}
        />
        <datalist id={datalistId}>
          {knownOwnerEmails.map((email) => (
            <option key={email} value={email}>
              {email}
            </option>
          ))}
        </datalist>
      </Field>
    </form>
  )
}

export function ReassignOwnerModal({ open, onOpenChange, link }: ReassignOwnerModalProps) {
  const { t } = useTranslation()
  const [saving, setSaving] = useState(false)
  const formId = `reassign-owner-form-${useId()}`

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen && saving) return
    onOpenChange(nextOpen)
  }

  return (
    <ResponsiveModal
      open={open}
      onOpenChange={handleOpenChange}
      title={t('links.owner.reassign')}
      description={t('links.owner.reassign_description')}
      preventClose={saving}
      footer={
        <>
          <Button
            type="button"
            variant="secondary"
            className="w-full sm:w-auto"
            disabled={saving}
            onClick={() => handleOpenChange(false)}
          >
            {t('common.cancel')}
          </Button>
          <Button
            type="submit"
            form={formId}
            className="w-full sm:w-auto"
            disabled={saving}
            aria-busy={saving}
          >
            {saving ? (
              <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" />
            ) : null}
            {t('common.save')}
          </Button>
        </>
      }
    >
      {open ? (
        <ReassignOwnerForm
          key={`${link.slug}-${link.ownerEmail ?? ''}`}
          formId={formId}
          link={link}
          saving={saving}
          onSavingChange={setSaving}
          onSaved={() => onOpenChange(false)}
        />
      ) : null}
    </ResponsiveModal>
  )
}
