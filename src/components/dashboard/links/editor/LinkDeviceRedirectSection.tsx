import { useTranslation } from 'react-i18next'

import { AccordionItem } from '@/components/ui/accordion'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { isInvalid, toFieldErrors } from '@/lib/validation'

import {
  type LinkEditorFormApi,
  LinkEditorSectionContent,
  SectionTrigger,
} from './LinkEditorShared'

export interface LinkDeviceRedirectSectionProps {
  form: LinkEditorFormApi
  formId: string
  validateOptionalUrl: (args: { value: string }) => string | undefined
}

export function LinkDeviceRedirectSection({
  form,
  formId,
  validateOptionalUrl,
}: LinkDeviceRedirectSectionProps) {
  const { t } = useTranslation()

  return (
    <AccordionItem value="device">
      <form.Subscribe
        selector={({ values }) =>
          [values.google?.trim(), values.apple?.trim()].filter(Boolean).length
        }
      >
        {(count) => <SectionTrigger label={t('links.form.device_redirect')} count={count} />}
      </form.Subscribe>
      <LinkEditorSectionContent>
        <FieldGroup className="gap-4">
          <form.Field
            name="google"
            validators={{ onBlur: validateOptionalUrl, onSubmit: validateOptionalUrl }}
          >
            {(field) => {
              const invalid = isInvalid(field)
              return (
                <Field data-invalid={invalid}>
                  <FieldLabel htmlFor={`${formId}-${field.name}`}>
                    {t('links.form.google_play')}
                  </FieldLabel>
                  <Input
                    id={`${formId}-${field.name}`}
                    name={field.name}
                    value={field.state.value}
                    placeholder="https://play.google.com/store/apps/…"
                    inputMode="url"
                    autoComplete="off"
                    aria-invalid={invalid || undefined}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  {invalid ? <FieldError errors={toFieldErrors(field.state.meta.errors)} /> : null}
                </Field>
              )
            }}
          </form.Field>

          <form.Field
            name="apple"
            validators={{ onBlur: validateOptionalUrl, onSubmit: validateOptionalUrl }}
          >
            {(field) => {
              const invalid = isInvalid(field)
              return (
                <Field data-invalid={invalid}>
                  <FieldLabel htmlFor={`${formId}-${field.name}`}>
                    {t('links.form.app_store')}
                  </FieldLabel>
                  <Input
                    id={`${formId}-${field.name}`}
                    name={field.name}
                    value={field.state.value}
                    placeholder="https://apps.apple.com/app/…"
                    inputMode="url"
                    autoComplete="off"
                    aria-invalid={invalid || undefined}
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  {invalid ? <FieldError errors={toFieldErrors(field.state.meta.errors)} /> : null}
                </Field>
              )
            }}
          </form.Field>
        </FieldGroup>
      </LinkEditorSectionContent>
    </AccordionItem>
  )
}
