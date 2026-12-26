import { addDays } from 'date-fns'
import { CalendarIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  formatMaskedLinkPasswordPlaceholder,
  isMaskedLinkPassword,
} from '#shared/utils/link-password'
import { AccordionItem } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { getFormatLocale } from '@/lib/i18n'
import { cn } from '@/lib/utils'
import { isInvalid, toFieldErrors } from '@/lib/validation'

import { FieldSwitch } from './FieldSwitch'
import {
  getGlobalOverrideBadge,
  type LinkEditorFormApi,
  LinkEditorSectionContent,
  SectionTrigger,
} from './LinkEditorShared'

const EXPIRATION_PRESETS = [
  { key: '1d', days: 1 },
  { key: '7d', days: 7 },
  { key: '30d', days: 30 },
  { key: '1y', days: 365 },
] as const

export interface LinkSettingsSectionProps {
  form: LinkEditorFormApi
  formId: string
  defaultRedirectWithQuery: boolean
  linkProxyEnabled: boolean
}

export function LinkSettingsSection({
  form,
  formId,
  defaultRedirectWithQuery,
  linkProxyEnabled,
}: LinkSettingsSectionProps) {
  const { t, i18n } = useTranslation()
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const [todayStart] = useState(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  })

  return (
    <AccordionItem value="link_settings">
      <form.Subscribe
        selector={({ values }) =>
          [
            values.redirectWithQuery !== defaultRedirectWithQuery,
            values.cloaking,
            values.proxy,
            values.unsafe,
            values.expiration,
            values.password,
          ].filter(Boolean).length
        }
      >
        {(count) => <SectionTrigger label={t('links.form.link_settings')} count={count} />}
      </form.Subscribe>
      <LinkEditorSectionContent>
        <FieldGroup className="gap-4">
          <form.Field name="redirectWithQuery">
            {(field) => {
              const badge = getGlobalOverrideBadge(field.state.value, defaultRedirectWithQuery, t)
              return (
                <FieldSwitch
                  id={`${formId}-${field.name}`}
                  checked={field.state.value}
                  onCheckedChange={field.handleChange}
                  label={t('links.form.redirect_with_query_label')}
                  description={t('links.form.redirect_with_query_description')}
                  badge={badge.label}
                  badgeVariant={badge.variant}
                />
              )
            }}
          </form.Field>

          <form.Field name="cloaking">
            {(field) => (
              <FieldSwitch
                id={`${formId}-${field.name}`}
                checked={field.state.value}
                onCheckedChange={(checked) => {
                  field.handleChange(checked)
                  if (checked && linkProxyEnabled) form.setFieldValue('proxy', false)
                }}
                label={t('links.form.cloaking_label')}
                description={t('links.form.cloaking_description')}
              />
            )}
          </form.Field>

          {linkProxyEnabled ? (
            <form.Field name="proxy">
              {(field) => (
                <FieldSwitch
                  id={`${formId}-${field.name}`}
                  checked={field.state.value}
                  onCheckedChange={(checked) => {
                    field.handleChange(checked)
                    if (checked) form.setFieldValue('cloaking', false)
                  }}
                  label={t('links.form.proxy_label')}
                  description={t('links.form.proxy_description')}
                />
              )}
            </form.Field>
          ) : null}

          <form.Field name="unsafe">
            {(field) => (
              <FieldSwitch
                id={`${formId}-${field.name}`}
                checked={field.state.value}
                onCheckedChange={field.handleChange}
                label={t('links.form.unsafe_label')}
                description={t('links.form.unsafe_description')}
              />
            )}
          </form.Field>

          <form.Field name="expiration">
            {(field) => {
              const invalid = isInvalid(field)
              return (
                <Field className="gap-2" data-invalid={invalid}>
                  <FieldContent>
                    <FieldLabel htmlFor={`${formId}-${field.name}`}>
                      {t('links.form.expiration')}
                    </FieldLabel>
                    <FieldDescription id={`${formId}-${field.name}-description`}>
                      {t('links.form.expiration_description')}
                    </FieldDescription>
                  </FieldContent>
                  <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                    <PopoverTrigger
                      render={
                        <Button
                          id={`${formId}-${field.name}`}
                          aria-describedby={`${formId}-${field.name}-description`}
                          type="button"
                          variant="outline"
                          className={cn(
                            'w-full justify-start text-start',
                            !field.state.value && 'text-muted-foreground',
                          )}
                        >
                          <CalendarIcon aria-hidden="true" className="me-2 size-4" />
                          {field.state.value
                            ? field.state.value.toLocaleDateString(getFormatLocale(i18n.language))
                            : t('links.form.pick_date')}
                        </Button>
                      }
                    />
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.state.value}
                        disabled={(date) => date < todayStart}
                        captionLayout="dropdown"
                        onSelect={(date) => {
                          field.handleChange(date)
                          setDatePickerOpen(false)
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {EXPIRATION_PRESETS.map((preset) => (
                      <Button
                        key={preset.key}
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => field.handleChange(addDays(todayStart, preset.days))}
                      >
                        {t(`links.form.exp_preset_${preset.key}`)}
                      </Button>
                    ))}
                    {field.state.value ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="xs"
                        onClick={() => field.handleChange(undefined)}
                      >
                        {t('links.form.clear_expiration')}
                      </Button>
                    ) : null}
                  </div>
                  {invalid ? <FieldError errors={toFieldErrors(field.state.meta.errors)} /> : null}
                </Field>
              )
            }}
          </form.Field>

          <form.Field name="password">
            {(field) => {
              const masked = isMaskedLinkPassword(field.state.value)
              return (
                <Field className="gap-2">
                  <FieldContent>
                    <FieldLabel htmlFor={`${formId}-${field.name}`}>
                      {t('links.form.password_label')}
                    </FieldLabel>
                    <FieldDescription id={`${formId}-${field.name}-description`}>
                      {t('links.form.password_description')}
                    </FieldDescription>
                  </FieldContent>
                  <Input
                    id={`${formId}-${field.name}`}
                    name={field.name}
                    value={masked ? '' : field.state.value}
                    placeholder={
                      masked
                        ? formatMaskedLinkPasswordPlaceholder(field.state.value)
                        : t('links.form.password_placeholder')
                    }
                    aria-describedby={`${formId}-${field.name}-description`}
                    type="password"
                    autoComplete="new-password"
                    data-1p-ignore=""
                    data-lpignore="true"
                    data-bwignore="true"
                    onBlur={field.handleBlur}
                    onChange={(event) => field.handleChange(event.target.value)}
                  />
                  {masked ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => field.handleChange('')}
                    >
                      {t('links.form.clear_password')}
                    </Button>
                  ) : null}
                </Field>
              )
            }}
          </form.Field>
        </FieldGroup>
      </LinkEditorSectionContent>
    </AccordionItem>
  )
}
