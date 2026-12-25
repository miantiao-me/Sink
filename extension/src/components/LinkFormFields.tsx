import { Eye, EyeOff, Sparkles } from 'lucide-react'
import { useId, useState } from 'react'

import type { Link } from '#shared/schemas/link'
import { toast } from '#shared/utils/browser-toast'
import { parseConfiguredDomains } from '#shared/utils/domain'
import { cleanTrackingParams } from '#shared/utils/url-clean'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ExtensionInput } from '~/components/ExtensionInput'
import type { useLinkForm } from '~/hooks/useLinkForm'
import type { Translator } from '~/lib/i18n'
import {
  EXPIRATION_LABEL_KEYS,
  type ExpirationPreset,
  hasFutureExpiration,
  shouldShowFieldError,
  validateTags,
  validateUrl,
} from '~/lib/link-form'
import type { InstanceProfile } from '~/lib/storage'

interface LinkFieldsProps {
  form: ReturnType<typeof useLinkForm>['form']
  instance: InstanceProfile
  t: Translator
}

export function LinkUrlField({ form, instance, t }: LinkFieldsProps) {
  const formId = useId()
  const validate = ({ value }: { value: string }) =>
    validateUrl(value, t, instance.cachedConfig?.maxUrlLength)
  return (
    <form.Field
      name="url"
      validators={{
        onBlur: validate,
        onSubmit: validate,
      }}
    >
      {(field) => {
        const showError = shouldShowFieldError(field.state.meta, form.state.submissionAttempts)
        const errorId = `${formId}-url-error`
        const cleanResult = cleanTrackingParams(field.state.value.trim())
        return (
          <Field className="gap-1" data-invalid={showError || undefined}>
            <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <FieldLabel htmlFor={`${formId}-url`}>{t('popup.form.url')}</FieldLabel>
              {cleanResult.removedCount > 0 ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-5 px-1.5 text-[11px] text-muted-foreground"
                  onClick={() => {
                    field.handleChange(cleanResult.cleanedUrl)
                    toast.success(
                      t('popup.form.cleaned_tracking', { count: cleanResult.removedCount }),
                    )
                  }}
                >
                  <Sparkles className="size-3" aria-hidden="true" />
                  {t('popup.form.clean_tracking', { count: cleanResult.removedCount })}
                </Button>
              ) : null}
            </div>
            <ExtensionInput
              id={`${formId}-url`}
              type="url"
              inputMode="url"
              placeholder={t('popup.form.url_placeholder')}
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
  )
}

export function LinkOptionsFields({
  form,
  instance,
  t,
  initialTitle,
  link,
}: LinkFieldsProps & {
  initialTitle?: string
  link?: Link
}) {
  const formId = useId()
  const [showPassword, setShowPassword] = useState(false)
  const configuredDomains = parseConfiguredDomains(instance.cachedConfig?.domains)
  const domainOptions =
    link?.domain && !configuredDomains.includes(link.domain)
      ? [link.domain, ...configuredDomains]
      : configuredDomains
  const canKeepExpiration = hasFutureExpiration(link?.expiration)
  const validate = ({ value }: { value: string }) => validateTags(value, t)
  return (
    <>
      {domainOptions.length > 0 ? (
        <form.Field name="domain">
          {(field) => (
            <Field className="gap-1">
              <FieldLabel htmlFor={`${formId}-domain`} className="text-xs">
                {t('popup.form.domain')}
              </FieldLabel>
              <Select
                value={field.state.value || '__default__'}
                onValueChange={(value) =>
                  field.handleChange(!value || value === '__default__' ? '' : value)
                }
              >
                <SelectTrigger id={`${formId}-domain`} size="sm" className="w-full min-w-0">
                  <SelectValue>
                    <span className="truncate">{field.state.value || t('common.none')}</span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__default__">{t('common.none')}</SelectItem>
                  {domainOptions.map((domain) => (
                    <SelectItem key={domain} value={domain}>
                      {domain}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
          )}
        </form.Field>
      ) : null}

      <form.Field name="comment">
        {(field) => (
          <Field className="gap-1">
            <div className="flex min-h-5 flex-wrap items-center justify-between gap-x-2 gap-y-1">
              <FieldLabel htmlFor={`${formId}-comment`} className="text-xs">
                {t('popup.form.comment')}
              </FieldLabel>
              {initialTitle && !field.state.value.trim() ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  className="h-5 px-1.5 text-[11px] text-muted-foreground"
                  onClick={() => field.handleChange(initialTitle.slice(0, 2048))}
                >
                  {t('popup.form.use_page_title')}
                </Button>
              ) : null}
            </div>
            <ExtensionInput
              id={`${formId}-comment`}
              density="compact"
              placeholder={t('popup.form.comment_placeholder')}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(e) => field.handleChange(e.target.value)}
            />
          </Field>
        )}
      </form.Field>

      <form.Field
        name="tags"
        validators={{
          onBlur: validate,
          onSubmit: validate,
        }}
      >
        {(field) => {
          const showError = shouldShowFieldError(field.state.meta, form.state.submissionAttempts)
          const errorId = `${formId}-tags-error`
          return (
            <Field className="gap-1" data-invalid={showError || undefined}>
              <FieldLabel htmlFor={`${formId}-tags`} className="text-xs">
                {t('popup.form.tags')}
              </FieldLabel>
              <ExtensionInput
                id={`${formId}-tags`}
                density="compact"
                placeholder={t('popup.form.tags_placeholder')}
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

      <div className="grid grid-cols-2 gap-2 max-[359px]:grid-cols-1">
        <form.Field name="expiration">
          {(field) => (
            <Field className="gap-1">
              <FieldLabel htmlFor={`${formId}-expiration`} className="text-xs">
                {t('popup.form.expiration')}
              </FieldLabel>
              <Select
                value={field.state.value}
                onValueChange={(value) => {
                  if (value) field.handleChange(value as ExpirationPreset)
                }}
              >
                <SelectTrigger id={`${formId}-expiration`} size="sm" className="w-full min-w-0">
                  <SelectValue>
                    <span className="truncate">{t(EXPIRATION_LABEL_KEYS[field.state.value])}</span>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {canKeepExpiration ? (
                    <SelectItem value="keep">{t('popup.form.exp_keep')}</SelectItem>
                  ) : null}
                  <SelectItem value="never">{t('popup.form.exp_never')}</SelectItem>
                  <SelectItem value="1d">{t('popup.form.exp_1d')}</SelectItem>
                  <SelectItem value="7d">{t('popup.form.exp_7d')}</SelectItem>
                  <SelectItem value="30d">{t('popup.form.exp_30d')}</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          )}
        </form.Field>
        <form.Field name="password">
          {(field) => (
            <Field className="gap-1">
              <FieldLabel htmlFor={`${formId}-password`} className="text-xs">
                {t('popup.form.password')}
              </FieldLabel>
              <div className="relative">
                <ExtensionInput
                  id={`${formId}-password`}
                  density="compact"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  className="pr-8"
                  placeholder={
                    link?.password
                      ? t('popup.form.password_keep_placeholder')
                      : t('popup.form.password_placeholder')
                  }
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-xs"
                  aria-label={
                    showPassword ? t('popup.form.hide_password') : t('popup.form.show_password')
                  }
                  className="absolute top-1/2 right-1 -translate-y-1/2"
                  onClick={() => setShowPassword((prev) => !prev)}
                >
                  {showPassword ? (
                    <EyeOff className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Eye className="size-3.5" aria-hidden="true" />
                  )}
                </Button>
              </div>
            </Field>
          )}
        </form.Field>
      </div>
    </>
  )
}
