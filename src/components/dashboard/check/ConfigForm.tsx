import { useForm } from '@tanstack/react-form'
import { useTranslation } from 'react-i18next'

import { LinkCheckConfigSchema } from '#shared/schemas/link-check'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import type { LinkCheckPhase } from '@/hooks/use-link-check'
import { isInvalid, makeZodValidator, toFieldErrors } from '@/lib/validation'
import type { LinkCheckConfig } from '@/types'

const fields = [
  {
    name: 'timeout',
    label: 'timeout',
    max: 30,
    validate: makeZodValidator(LinkCheckConfigSchema.shape.timeout),
  },
  {
    name: 'batchSize',
    label: 'batch_size',
    max: 10,
    validate: makeZodValidator(LinkCheckConfigSchema.shape.batchSize),
  },
] as const

export interface CheckConfigFormProps {
  phase: LinkCheckPhase
  hasLinks: boolean
  onStart: (config: LinkCheckConfig) => void
  onStop: () => void
  onReload: () => void
}

export function CheckConfigForm({
  phase,
  hasLinks,
  onStart,
  onStop,
  onReload,
}: CheckConfigFormProps) {
  const { t } = useTranslation()
  const checking = phase === 'checking'
  const loadingLinks = phase === 'loading'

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
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <FieldGroup className="grid grid-cols-2 gap-x-4 gap-y-3">
        {fields.map(({ name, label, max, validate }) => (
          <form.Field key={name} name={name} validators={{ onBlur: validate, onSubmit: validate }}>
            {(field) => {
              const invalid = isInvalid(field)
              return (
                <Field
                  className="row-span-3 grid min-w-0 grid-rows-subgrid items-start"
                  data-invalid={invalid}
                >
                  <FieldLabel htmlFor={name}>{t('check.config.' + label)}</FieldLabel>
                  <Input
                    id={name}
                    name={name}
                    type="number"
                    disabled={checking}
                    min={1}
                    max={max}
                    step={1}
                    inputMode="numeric"
                    autoComplete="off"
                    value={Number.isFinite(field.state.value) ? field.state.value : ''}
                    aria-invalid={invalid || undefined}
                    aria-describedby={
                      name + '-description' + (invalid ? ' ' + name + '-error' : '')
                    }
                    onBlur={field.handleBlur}
                    onChange={(event) =>
                      field.handleChange(
                        event.target.value === '' ? undefined : event.target.valueAsNumber,
                      )
                    }
                  />
                  <div className="space-y-1">
                    <FieldDescription id={name + '-description'}>
                      {t('check.config.' + label + '_description')}
                    </FieldDescription>
                    {invalid ? (
                      <FieldError
                        id={name + '-error'}
                        errors={toFieldErrors(field.state.meta.errors)}
                      />
                    ) : null}
                  </div>
                </Field>
              )
            }}
          </form.Field>
        ))}
      </FieldGroup>

      <div className="flex flex-wrap gap-2">
        {checking ? (
          <Button type="button" variant="destructive" onClick={onStop}>
            {t('check.actions.stop')}
          </Button>
        ) : (
          <Button type="submit" disabled={loadingLinks || !hasLinks}>
            {t('check.actions.start')}
          </Button>
        )}
        <Button
          type="button"
          variant="outline"
          disabled={checking || loadingLinks}
          onClick={onReload}
        >
          {loadingLinks ? t('check.actions.loading') : t('check.actions.reload')}
        </Button>
      </div>
    </form>
  )
}
