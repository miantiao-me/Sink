import { useForm } from '@tanstack/react-form'
import { LoaderCircle, ShieldCheck } from 'lucide-react'
import { useId, useState } from 'react'
import { z } from 'zod'

import { parseConfiguredDomains } from '#shared/utils/domain'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { formatSinkError, verifyInstance } from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import { requestOriginPermission } from '~/lib/permissions'
import { type InstanceProfile, upsertInstanceProfile } from '~/lib/storage'
import { normalizeInstanceOrigin } from '~/lib/url'

export interface InstanceFormProps {
  initialValue?: InstanceProfile
  compact?: boolean
  t: Translator
  onSaved: (profile: InstanceProfile) => void
  onCancel?: () => void
}

const InstanceSchema = z.object({
  origin: z
    .string()
    .trim()
    .refine((value) => Boolean(normalizeInstanceOrigin(value))),
  siteToken: z.string().trim().min(8),
  defaultDomain: z.string().trim(),
})

export function InstanceForm({
  initialValue,
  compact = false,
  t,
  onSaved,
  onCancel,
}: InstanceFormProps) {
  const [submitError, setSubmitError] = useState<string | null>(null)
  const formId = useId()

  const form = useForm({
    defaultValues: {
      origin: initialValue?.origin ?? '',
      siteToken: initialValue?.siteToken ?? '',
      defaultDomain: initialValue?.defaultDomain ?? '',
    },
    onSubmit: async ({ value }) => {
      setSubmitError(null)
      const parsed = InstanceSchema.safeParse(value)
      if (!parsed.success) return

      const origin = normalizeInstanceOrigin(parsed.data.origin)
      if (!origin) {
        setSubmitError(t('options.form.origin_invalid'))
        return
      }

      const granted = await requestOriginPermission(origin)
      if (!granted) {
        setSubmitError(t('options.form.permission_denied', { origin }))
        return
      }

      try {
        const { config } = await verifyInstance(origin, parsed.data.siteToken)
        const configuredDomains = parseConfiguredDomains(config.domains)
        const selectedDomain =
          parsed.data.defaultDomain && configuredDomains.includes(parsed.data.defaultDomain)
            ? parsed.data.defaultDomain
            : undefined

        const saved = await upsertInstanceProfile({
          id: initialValue?.id,
          origin,
          siteToken: parsed.data.siteToken,
          defaultDomain: selectedDomain,
          cachedConfig: config,
          lastVerifiedAt: Date.now(),
        })
        onSaved(saved)
      } catch (error) {
        setSubmitError(formatSinkError(error, t))
      }
    },
  })

  return (
    <form
      noValidate
      className="flex flex-col gap-3.5"
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        void form.handleSubmit()
      }}
    >
      <FieldGroup className="gap-3">
        <form.Field
          name="origin"
          validators={{
            onBlur: ({ value }) =>
              normalizeInstanceOrigin(value) ? undefined : t('options.form.origin_invalid'),
            onSubmit: ({ value }) =>
              normalizeInstanceOrigin(value) ? undefined : t('options.form.origin_invalid'),
          }}
        >
          {(field) => {
            const showError =
              (field.state.meta.isTouched || form.state.submissionAttempts > 0) &&
              field.state.meta.errors.length > 0
            const errorId = `${formId}-origin-error`
            const hintId = `${formId}-origin-hint`
            return (
              <Field className="gap-1.5" data-invalid={showError || undefined}>
                <FieldLabel htmlFor={`${formId}-origin`}>{t('options.form.origin')}</FieldLabel>
                <FieldDescription id={hintId} className="text-xs">
                  {t('options.form.origin_hint')}
                </FieldDescription>
                <Input
                  id={`${formId}-origin`}
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  placeholder={t('options.form.origin_placeholder')}
                  value={field.state.value}
                  aria-invalid={showError}
                  aria-describedby={showError ? `${hintId} ${errorId}` : hintId}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {showError ? (
                  <FieldError id={errorId}>{String(field.state.meta.errors[0])}</FieldError>
                ) : null}
              </Field>
            )
          }}
        </form.Field>

        <form.Field
          name="siteToken"
          validators={{
            onBlur: ({ value }) =>
              value.trim().length >= 8 ? undefined : t('options.form.token_required'),
            onSubmit: ({ value }) =>
              value.trim().length >= 8 ? undefined : t('options.form.token_required'),
          }}
        >
          {(field) => {
            const showError =
              (field.state.meta.isTouched || form.state.submissionAttempts > 0) &&
              field.state.meta.errors.length > 0
            const errorId = `${formId}-token-error`
            const hintId = `${formId}-token-hint`
            return (
              <Field className="gap-1.5" data-invalid={showError || undefined}>
                <FieldLabel htmlFor={`${formId}-token`}>{t('options.form.token')}</FieldLabel>
                <FieldDescription id={hintId} className="text-xs">
                  {t('options.form.token_hint')}
                </FieldDescription>
                <Input
                  id={`${formId}-token`}
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={t('options.form.token_placeholder')}
                  value={field.state.value}
                  aria-invalid={showError}
                  aria-describedby={showError ? `${hintId} ${errorId}` : hintId}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {showError ? (
                  <FieldError id={errorId}>{String(field.state.meta.errors[0])}</FieldError>
                ) : null}
              </Field>
            )
          }}
        </form.Field>
      </FieldGroup>

      {submitError ? (
        <Alert variant="destructive">
          <AlertDescription className="text-xs">{submitError}</AlertDescription>
        </Alert>
      ) : null}

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <div className="flex items-center justify-end gap-2">
            {onCancel ? (
              <Button type="button" variant="outline" size="sm" onClick={onCancel}>
                {t('common.cancel')}
              </Button>
            ) : null}
            <Button
              type="submit"
              size="sm"
              className={compact ? 'w-full' : undefined}
              disabled={isSubmitting}
            >
              {isSubmitting ? (
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <ShieldCheck className="size-3.5" aria-hidden="true" />
              )}
              {isSubmitting ? t('options.form.verifying') : t('options.form.verify_and_save')}
            </Button>
          </div>
        )}
      </form.Subscribe>
    </form>
  )
}
