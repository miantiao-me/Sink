import { useForm, useStore } from '@tanstack/react-form'
import { useNavigate } from '@tanstack/react-router'
import { AlertCircle, LoaderCircle } from 'lucide-react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { apiFetch } from '@/lib/api'
import { removeAuthToken, setAuthToken } from '@/lib/auth-token'
import { isInvalid, toFieldErrors } from '@/lib/validation'
import { useAuthStore } from '@/stores/useAuthStore'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'
import type { VerifyResponse } from '@/types'

export function LoginForm() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const previewMode = useRuntimeConfigStore((state) => state.config.previewMode)
  const setAuthSession = useAuthStore((state) => state.setAuthSession)
  const [submitError, setSubmitError] = useState('')
  const tokenInputRef = useRef<HTMLInputElement | null>(null)

  const form = useForm({
    defaultValues: {
      token: '',
    },
    onSubmitInvalid: () => {
      tokenInputRef.current?.focus()
    },
    onSubmit: async ({ value }) => {
      setSubmitError('')
      try {
        setAuthToken(value.token)
        const session = await apiFetch<VerifyResponse>('/api/verify', { skipAuthRedirect: true })
        setAuthSession(session)
        await navigate({ to: '/dashboard/links' })
      } catch (error) {
        removeAuthToken()
        console.error(error)
        setSubmitError(t('login.failed'))
      }
    },
  })

  const isSubmitting = useStore(form.store, (state) => state.isSubmitting)

  return (
    <form
      className="space-y-6"
      aria-busy={isSubmitting}
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <Input
        type="text"
        name="username"
        autoComplete="username"
        value="root"
        readOnly
        className="sr-only size-px min-h-px min-w-px p-0"
        tabIndex={-1}
        aria-hidden="true"
      />
      <FieldGroup>
        <form.Field
          name="token"
          validators={{
            onSubmit: ({ value }) => (!value ? t('login.token_required') : undefined),
          }}
        >
          {(field) => {
            const invalid = isInvalid(field)
            return (
              <Field data-invalid={invalid}>
                <FieldLabel htmlFor="token">{t('login.token_label')}</FieldLabel>
                <Input
                  id="token"
                  ref={tokenInputRef}
                  type="password"
                  name="password"
                  autoComplete="current-password"
                  placeholder="********"
                  value={field.state.value}
                  onChange={(event) => {
                    field.handleChange(event.target.value)
                    if (submitError) setSubmitError('')
                  }}
                  onBlur={field.handleBlur}
                  aria-invalid={invalid || undefined}
                  aria-describedby={invalid ? 'token-error' : undefined}
                  autoCapitalize="none"
                  spellCheck={false}
                  disabled={isSubmitting}
                />
                {invalid ? (
                  <FieldError id="token-error" errors={toFieldErrors(field.state.meta.errors)} />
                ) : null}
              </Field>
            )
          }}
        </form.Field>
      </FieldGroup>

      {submitError ? (
        <Alert variant="destructive" role="alert">
          <AlertCircle aria-hidden="true" className="size-4" />
          <AlertTitle>{submitError}</AlertTitle>
        </Alert>
      ) : null}

      {previewMode ? (
        <Alert>
          <AlertCircle aria-hidden="true" className="size-4" />
          <AlertTitle>{t('login.tips')}</AlertTitle>
          <AlertDescription>
            {t('login.preview_token')}{' '}
            <code className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-foreground">
              SinkCool
            </code>
          </AlertDescription>
        </Alert>
      ) : null}

      <Button className="w-full" type="submit" disabled={isSubmitting} aria-busy={isSubmitting}>
        {isSubmitting ? (
          <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
        ) : null}
        {t(isSubmitting ? 'login.logging_in' : 'login.submit')}
      </Button>
    </form>
  )
}
