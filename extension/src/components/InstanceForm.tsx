import { useForm } from '@tanstack/react-form'
import { ChevronDown, LoaderCircle, ShieldCheck } from 'lucide-react'
import { type ClipboardEvent, useId, useState } from 'react'

import { parseAccessHeaders } from '#shared/utils/access'
import { parseConfiguredDomains } from '#shared/utils/domain'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { cn } from '@/lib/utils'
import { ExtensionInput } from '~/components/ExtensionInput'
import { formatSinkError, SinkApiError, verifyInstance } from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import { shouldShowFieldError } from '~/lib/link-form'
import { requestOriginPermission } from '~/lib/permissions'
import { type InstanceProfile, upsertInstanceProfile } from '~/lib/storage'
import { normalizeInstanceOrigin } from '~/lib/url'

export interface InstanceFormProps {
  initialValue?: InstanceProfile
  compact?: boolean
  t: Translator
  onSaved?: (profile: InstanceProfile) => void
  onCancel?: () => void
}

export function InstanceForm({
  initialValue,
  compact = false,
  t,
  onSaved,
  onCancel,
}: InstanceFormProps) {
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [accessOpen, setAccessOpen] = useState(
    Boolean(initialValue?.cfAccessClientId || initialValue?.cfAccessClientSecret),
  )
  const formId = useId()

  const form = useForm({
    defaultValues: {
      origin: initialValue?.origin ?? '',
      siteToken: initialValue?.siteToken ?? '',
      cfAccessClientId: initialValue?.cfAccessClientId ?? '',
      cfAccessClientSecret: initialValue?.cfAccessClientSecret ?? '',
      defaultDomain: initialValue?.defaultDomain ?? '',
    },
    onSubmit: async ({ value }) => {
      setSubmitError(null)
      const origin = normalizeInstanceOrigin(value.origin)
      const siteToken = value.siteToken.trim()
      if (!origin || siteToken.length < 8) return

      const cfAccessClientId = value.cfAccessClientId.trim()
      const cfAccessClientSecret = value.cfAccessClientSecret.trim()
      if (Boolean(cfAccessClientId) !== Boolean(cfAccessClientSecret)) {
        setAccessOpen(true)
        setSubmitError(t('options.form.cf_access_pair_required'))
        return
      }

      const defaultDomain = value.defaultDomain.trim()
      const auth = {
        origin,
        siteToken,
        cfAccessClientId: cfAccessClientId || undefined,
        cfAccessClientSecret: cfAccessClientSecret || undefined,
      }
      try {
        const granted = await requestOriginPermission(origin)
        if (!granted) {
          setSubmitError(t('options.form.permission_denied', { origin }))
          return
        }
        const { config, verify } = await verifyInstance(auth)
        const configuredDomains = parseConfiguredDomains(config.domains)
        const selectedDomain =
          defaultDomain && configuredDomains.includes(defaultDomain) ? defaultDomain : undefined

        const saved = await upsertInstanceProfile({
          id: initialValue?.id,
          ...auth,
          defaultDomain: selectedDomain,
          cachedConfig: config,
          disableOg: verify.disableOg,
          redirectWithQuery: verify.redirectWithQuery,
          lastVerifiedAt: Date.now(),
        })
        onSaved?.(saved)
      } catch (error) {
        if (error instanceof SinkApiError && error.code === 'access') setAccessOpen(true)
        setSubmitError(formatSinkError(error, t))
      }
    },
  })

  function pasteAccessHeaders(event: ClipboardEvent<HTMLInputElement>) {
    const headers = parseAccessHeaders(event.clipboardData.getData('text'))
    if (!headers) return
    event.preventDefault()
    if (headers.id) form.setFieldValue('cfAccessClientId', headers.id)
    if (headers.secret) form.setFieldValue('cfAccessClientSecret', headers.secret)
    setSubmitError(null)
  }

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
            const showError = shouldShowFieldError(field.state.meta, form.state.submissionAttempts)
            const errorId = `${formId}-origin-error`
            const hintId = `${formId}-origin-hint`
            return (
              <Field className="gap-1" data-invalid={showError || undefined}>
                <FieldLabel htmlFor={`${formId}-origin`}>{t('options.form.origin')}</FieldLabel>
                <FieldDescription id={hintId} className="text-xs">
                  {t('options.form.origin_hint')}
                </FieldDescription>
                <ExtensionInput
                  id={`${formId}-origin`}
                  type="url"
                  inputMode="url"
                  autoComplete="url"
                  placeholder={t('options.form.origin_placeholder')}
                  value={field.state.value}
                  aria-invalid={showError}
                  aria-describedby={showError ? `${hintId} ${errorId}` : hintId}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    const next = e.target.value
                    const previousOrigin = normalizeInstanceOrigin(field.state.value)
                    if (previousOrigin && normalizeInstanceOrigin(next) !== previousOrigin) {
                      form.setFieldValue('siteToken', '')
                      form.setFieldValue('cfAccessClientId', '')
                      form.setFieldValue('cfAccessClientSecret', '')
                    }
                    field.handleChange(next)
                  }}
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
            const showError = shouldShowFieldError(field.state.meta, form.state.submissionAttempts)
            const errorId = `${formId}-token-error`
            return (
              <Field className="gap-1" data-invalid={showError || undefined}>
                <FieldLabel htmlFor={`${formId}-token`}>{t('options.form.token')}</FieldLabel>
                <ExtensionInput
                  id={`${formId}-token`}
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  placeholder={t('options.form.token_placeholder')}
                  value={field.state.value}
                  aria-invalid={showError}
                  aria-describedby={showError ? errorId : undefined}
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

      <Collapsible open={accessOpen} onOpenChange={setAccessOpen}>
        <CollapsibleTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="w-full justify-between px-1 text-muted-foreground"
            />
          }
        >
          <span>{t('options.form.cf_access_title')}</span>
          <ChevronDown
            className={cn('size-3.5 transition-transform duration-150', accessOpen && 'rotate-180')}
            aria-hidden="true"
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-2">
          <div className="flex flex-col gap-3">
            <p className="text-xs text-muted-foreground">{t('options.form.cf_access_hint')}</p>
            <form.Field name="cfAccessClientId">
              {(field) => (
                <Field className="gap-1">
                  <FieldLabel htmlFor={`${formId}-cf-id`}>
                    {t('options.form.cf_access_client_id')}
                  </FieldLabel>
                  <ExtensionInput
                    id={`${formId}-cf-id`}
                    density="compact"
                    onPaste={pasteAccessHeaders}
                    autoComplete="off"
                    spellCheck={false}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                </Field>
              )}
            </form.Field>
            <form.Field name="cfAccessClientSecret">
              {(field) => (
                <Field className="gap-1">
                  <FieldLabel htmlFor={`${formId}-cf-secret`}>
                    {t('options.form.cf_access_client_secret')}
                  </FieldLabel>
                  <ExtensionInput
                    id={`${formId}-cf-secret`}
                    density="compact"
                    onPaste={pasteAccessHeaders}
                    type="password"
                    autoComplete="off"
                    spellCheck={false}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                </Field>
              )}
            </form.Field>
          </div>
        </CollapsibleContent>
      </Collapsible>

      {submitError ? (
        <Alert variant="destructive">
          <AlertDescription className="text-xs">{submitError}</AlertDescription>
        </Alert>
      ) : null}

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <div className="flex flex-col-reverse gap-2 min-[480px]:flex-row min-[480px]:justify-end">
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
                <LoaderCircle className="size-3.5 motion-safe:animate-spin" aria-hidden="true" />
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
