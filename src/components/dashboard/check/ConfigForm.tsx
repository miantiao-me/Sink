import { useForm } from '@tanstack/react-form'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LinkCheckConfigSchema } from '#shared/schemas/link-check'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { makeZodValidator } from '@/lib/validation'
import type { LinkCheckConfig } from '@/types'

import { ClearResultsDialog } from './ClearResultsDialog'

const validateTimeout = makeZodValidator(LinkCheckConfigSchema.shape.timeout)
const validateBatchSize = makeZodValidator(LinkCheckConfigSchema.shape.batchSize)

function toErrors(errors: unknown[]): Array<{ message: string }> {
  return errors
    .map((err) => (typeof err === 'string' ? { message: err } : null))
    .filter((item): item is { message: string } => item !== null)
}

export interface CheckConfigFormProps {
  checking: boolean
  loadingLinks: boolean
  hasLinks: boolean
  hasResults: boolean
  exportDisabled: boolean
  onStart: (config: LinkCheckConfig) => void
  onStop: () => void
  onClear: () => void
  onExport: () => void
  onReload: () => void
}

export function CheckConfigForm({
  checking,
  loadingLinks,
  hasLinks,
  hasResults,
  exportDisabled,
  onStart,
  onStop,
  onClear,
  onExport,
  onReload,
}: CheckConfigFormProps) {
  const { t } = useTranslation()
  const [clearDialogOpen, setClearDialogOpen] = useState(false)

  const form = useForm({
    defaultValues: {
      timeout: 6 as number | undefined,
      batchSize: 6 as number | undefined,
    },
    onSubmit: ({ value }) => {
      onStart(LinkCheckConfigSchema.parse(value))
    },
  })

  return (
    <>
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <FieldGroup className="grid gap-4 md:grid-cols-2">
          <form.Field
            name="timeout"
            validators={{ onBlur: validateTimeout, onSubmit: validateTimeout }}
          >
            {(field) => {
              const invalid =
                field.state.meta.isTouched &&
                !field.state.meta.isValid &&
                field.state.meta.errors.length > 0
              return (
                <Field data-invalid={invalid}>
                  <FieldLabel htmlFor="timeout">{t('check.config.timeout')}</FieldLabel>
                  <Input
                    id="timeout"
                    name="timeout"
                    type="number"
                    min={1}
                    max={30}
                    step={1}
                    inputMode="numeric"
                    autoComplete="off"
                    value={
                      typeof field.state.value === 'number' && Number.isFinite(field.state.value)
                        ? field.state.value
                        : ''
                    }
                    aria-invalid={invalid || undefined}
                    aria-describedby={`timeout-description${invalid ? ' timeout-error' : ''}`}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      const raw = event.target.value
                      field.handleChange(raw === '' ? undefined : event.target.valueAsNumber)
                    }}
                  />
                  <FieldDescription id="timeout-description">
                    {t('check.config.timeout_description')}
                  </FieldDescription>
                  {invalid ? (
                    <FieldError id="timeout-error" errors={toErrors(field.state.meta.errors)} />
                  ) : null}
                </Field>
              )
            }}
          </form.Field>

          <form.Field
            name="batchSize"
            validators={{ onBlur: validateBatchSize, onSubmit: validateBatchSize }}
          >
            {(field) => {
              const invalid =
                field.state.meta.isTouched &&
                !field.state.meta.isValid &&
                field.state.meta.errors.length > 0
              return (
                <Field data-invalid={invalid}>
                  <FieldLabel htmlFor="batchSize">{t('check.config.batch_size')}</FieldLabel>
                  <Input
                    id="batchSize"
                    name="batchSize"
                    type="number"
                    min={1}
                    max={10}
                    step={1}
                    inputMode="numeric"
                    autoComplete="off"
                    value={
                      typeof field.state.value === 'number' && Number.isFinite(field.state.value)
                        ? field.state.value
                        : ''
                    }
                    aria-invalid={invalid || undefined}
                    aria-describedby={`batchSize-description${invalid ? ' batchSize-error' : ''}`}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      const raw = event.target.value
                      field.handleChange(raw === '' ? undefined : event.target.valueAsNumber)
                    }}
                  />
                  <FieldDescription id="batchSize-description">
                    {t('check.config.batch_size_description')}
                  </FieldDescription>
                  {invalid ? (
                    <FieldError id="batchSize-error" errors={toErrors(field.state.meta.errors)} />
                  ) : null}
                </Field>
              )
            }}
          </form.Field>
        </FieldGroup>

        <div className="flex flex-wrap gap-2">
          <Button type="submit" disabled={checking || loadingLinks || !hasLinks}>
            {checking ? t('check.actions.checking') : t('check.actions.start')}
          </Button>
          <Button type="button" variant="destructive" disabled={!checking} onClick={onStop}>
            {t('check.actions.stop')}
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={checking || loadingLinks}
            onClick={onReload}
          >
            {loadingLinks ? t('check.actions.loading') : t('check.actions.reload')}
          </Button>
          <Button
            type="button"
            variant="destructive"
            disabled={checking || !hasResults}
            onClick={() => setClearDialogOpen(true)}
          >
            {t('check.actions.clear')}
          </Button>
          <Button type="button" variant="outline" disabled={exportDisabled} onClick={onExport}>
            {t('check.actions.export')}
          </Button>
        </div>
      </form>

      <ClearResultsDialog
        open={clearDialogOpen}
        onOpenChange={setClearDialogOpen}
        onConfirm={onClear}
      />
    </>
  )
}
