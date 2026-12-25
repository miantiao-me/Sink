import { LoaderCircle } from 'lucide-react'

import type { Link } from '#shared/schemas/link'
import { toast } from '#shared/utils/browser-toast'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { DialogFooter } from '@/components/ui/dialog'
import { FieldGroup } from '@/components/ui/field'
import { useLinkForm } from '~/hooks/useLinkForm'
import { editLink } from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import { editPayload, hasFutureExpiration } from '~/lib/link-form'
import { broadcastLinkMutated } from '~/lib/messages'
import type { InstanceProfile } from '~/lib/storage'

import { LinkUrlField, LinkOptionsFields } from './LinkFormFields'

interface EditLinkFormProps {
  instance: InstanceProfile
  link: Link
  t: Translator
  onCancel: () => void
  onSaved: (updated: Link) => void
}

export function EditLinkForm({ instance, link, t, onCancel, onSaved }: EditLinkFormProps) {
  const { form, submitError } = useLinkForm(
    {
      slug: link.slug,
      url: link.url,
      domain: link.domain ?? '',
      tags: (link.tags ?? []).join(', '),
      comment: link.comment ?? '',
      expiration: hasFutureExpiration(link.expiration) ? 'keep' : 'never',
      password: '',
    },
    t,
    async (value) => {
      const response = await editLink(instance, editPayload(link, value))
      broadcastLinkMutated(instance.origin)
      toast.success(t('edit.updated', { slug: response.link.slug }))
      onSaved(response.link)
    },
  )

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        void form.handleSubmit()
      }}
    >
      <FieldGroup className="gap-3">
        <LinkUrlField form={form} instance={instance} t={t} />
        <LinkOptionsFields form={form} instance={instance} t={t} link={link} />
      </FieldGroup>

      {submitError ? (
        <Alert variant="destructive">
          <AlertDescription className="text-xs">{submitError}</AlertDescription>
        </Alert>
      ) : null}

      <DialogFooter className="flex-row flex-wrap justify-end">
        <Button type="button" variant="outline" size="sm" onClick={onCancel}>
          {t('common.cancel')}
        </Button>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(isSubmitting) => (
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting ? (
                <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
              ) : null}
              {isSubmitting ? t('edit.saving') : t('common.save')}
            </Button>
          )}
        </form.Subscribe>
      </DialogFooter>
    </form>
  )
}
