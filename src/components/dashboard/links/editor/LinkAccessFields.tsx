import { useStore } from '@tanstack/react-form'
import { format } from 'date-fns'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { durationUnits, presets, type DurationUnit } from '#shared/utils/expiration'
import {
  isMaskedLinkPassword,
  formatMaskedLinkPasswordPlaceholder,
} from '#shared/utils/link-password'
import { Field, FieldLabel, FieldError } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

import { FieldSwitch } from './FieldSwitch'
import type { LinkEditorFormApi } from './LinkEditorShared'

interface Props {
  form: LinkEditorFormApi
  formId: string
}

export function LinkAccessFields({ form, formId }: Props) {
  const { t } = useTranslation()
  const stored = form.options.defaultValues?.password ?? ''
  const [protectedLink, setProtectedLink] = useState(Boolean(stored))
  const date = useStore(form.store, (s) => s.values.expiration)
  const duration = useStore(form.store, (s) => s.values.duration)
  const mode = typeof duration === 'object' ? 'custom' : (duration ?? (date ? 'at' : 'never'))
  const labels = {
    never: t('links.form.exp_never'),
    '1h': t('links.form.exp_preset_1h'),
    '1d': t('links.form.exp_preset_1d'),
    '7d': t('links.form.exp_preset_7d'),
    '30d': t('links.form.exp_preset_30d'),
    '1y': t('links.form.exp_preset_1y'),
    custom: t('links.form.exp_custom'),
    at: t('links.form.exp_at'),
  }
  const expirationId = formId + '-expiration'
  const passwordId = formId + '-password'
  return (
    <>
      <Field>
        <FieldLabel htmlFor={expirationId}>{t('links.form.expiration')}</FieldLabel>
        <Select
          value={mode}
          onValueChange={(next) => {
            if (!next || next === mode) return
            form.setFieldValue(
              'expiration',
              next === 'at' ? new Date(Date.now() + 86400000) : undefined,
            )
            form.setFieldValue(
              'duration',
              next === 'custom'
                ? { amount: 1, unit: 'hours' }
                : Object.hasOwn(presets, next)
                  ? (next as keyof typeof presets)
                  : undefined,
            )
          }}
        >
          <SelectTrigger className="w-full" id={expirationId}>
            <SelectValue>{labels[mode]}</SelectValue>
          </SelectTrigger>
          <SelectContent>
            {Object.entries(labels).map(([key, label]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {typeof duration === 'object' ? (
          <div className="grid grid-cols-2 gap-2">
            <Input
              type="number"
              min={1}
              max={36500}
              required
              aria-label={t('links.form.exp_custom')}
              value={duration.amount || ''}
              onChange={(e) =>
                form.setFieldValue('duration', { ...duration, amount: Number(e.target.value) })
              }
            />
            <Select
              value={duration.unit}
              onValueChange={(unit) => {
                if (unit)
                  form.setFieldValue('duration', { ...duration, unit: unit as DurationUnit })
              }}
            >
              <SelectTrigger className="w-full" aria-label={t('links.form.expiration')}>
                <SelectValue>{t('links.form.' + duration.unit)}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                {Object.keys(durationUnits).map((unit) => (
                  <SelectItem key={unit} value={unit}>
                    {t('links.form.' + unit)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ) : null}
        <form.Field
          name="expiration"
          validators={{
            onSubmit: ({ value }) =>
              value && !(Math.floor(value.getTime() / 1000) > Math.floor(Date.now() / 1000))
                ? t('links.form.exp_future')
                : undefined,
          }}
        >
          {(field) =>
            field.state.value ? (
              <Field>
                <Input
                  type="datetime-local"
                  required
                  step="1"
                  aria-label={t('links.form.exp_at')}
                  value={
                    Number.isFinite(field.state.value.getTime())
                      ? format(field.state.value, "yyyy-MM-dd'T'HH:mm:ss")
                      : ''
                  }
                  onChange={(event) => field.handleChange(new Date(event.target.value))}
                />
                <FieldError>{field.state.meta.errors[0]}</FieldError>
              </Field>
            ) : null
          }
        </form.Field>
      </Field>
      <div className="space-y-3">
        <FieldSwitch
          id={passwordId + '-enabled'}
          label={t('links.form.password_label')}
          checked={protectedLink}
          onCheckedChange={(checked) => {
            setProtectedLink(checked)
            form.setFieldValue('password', checked ? stored : '')
          }}
        />
        {protectedLink ? (
          <form.Field name="password">
            {(field) => {
              const masked = isMaskedLinkPassword(field.state.value)
              return (
                <Input
                  id={passwordId}
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  aria-label={t('links.form.password_label')}
                  required={!masked}
                  data-1p-ignore=""
                  data-bwignore="true"
                  placeholder={
                    masked
                      ? formatMaskedLinkPasswordPlaceholder(field.state.value)
                      : t('links.form.password_label')
                  }
                  value={masked ? '' : field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value || stored)}
                />
              )
            }}
          </form.Field>
        ) : null}
      </div>
    </>
  )
}
