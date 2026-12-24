import { useForm, useStore } from '@tanstack/react-form'
import { Download, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { toast } from '#shared/utils/browser-toast'
import { createExportFilename } from '#shared/utils/export-file'
import { DatePresetSelect } from '@/components/dashboard/DatePresetSelect'
import { DashboardFilters } from '@/components/dashboard/Filters'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { apiFetchText, getApiErrorMessage } from '@/lib/api'
import type { AnalysisDatePreset } from '@/lib/dashboard-query'
import { saveAsCsv } from '@/lib/file'
import { computeDateRange, date2unix, unix2date } from '@/lib/time'
import { makeZodValidator, toFieldErrors } from '@/lib/validation'

import { AccessExportDateRangeDialog } from './AccessExportDateRangeDialog'

const validateSlugFilter = makeZodValidator(z.string().max(2048))

export function MigrateAccessExportForm() {
  const { t } = useTranslation()
  const [openCustomDateRange, setOpenCustomDateRange] = useState(false)
  const [customDateRange, setCustomDateRange] = useState<DateRange | undefined>()
  const [initialRange] = useState(() => computeDateRange('last-7d'))

  const form = useForm({
    defaultValues: {
      datePreset: 'last-7d' as AnalysisDatePreset | null,
      startAt: initialRange[0],
      endAt: initialRange[1],
      slug: '',
    },
    onSubmit: async ({ value }) => {
      try {
        const csv = await apiFetchText('/api/stats/export', {
          query: {
            startAt: value.startAt,
            endAt: value.endAt,
            ...(value.slug ? { slug: value.slug } : {}),
          },
        })
        saveAsCsv(csv, createExportFilename('sink-access', 'csv'))
        toast.success(t('migrate.access_export.success'))
      } catch (error) {
        toast.error(t('migrate.access_export.failed'), {
          description: getApiErrorMessage(error),
        })
      }
    },
  })

  const isExporting = useStore(form.store, (state) => state.isSubmitting)
  const currentStartAt = useStore(form.store, (state) => state.values.startAt)
  const currentEndAt = useStore(form.store, (state) => state.values.endAt)
  const currentDatePreset = useStore(form.store, (state) => state.values.datePreset)

  const handleSelectPreset = (preset: AnalysisDatePreset) => {
    const [startAt, endAt] = computeDateRange(preset)
    form.setFieldValue('datePreset', preset)
    form.setFieldValue('startAt', startAt)
    form.setFieldValue('endAt', endAt)
  }

  return (
    <>
      <form
        className="space-y-4"
        aria-busy={isExporting}
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="access-export-date-range">
              {t('migrate.access_export.date_range')}
            </FieldLabel>
            <DatePresetSelect
              id="access-export-date-range"
              datePreset={currentDatePreset}
              startAt={currentStartAt}
              endAt={currentEndAt}
              onSelectPreset={handleSelectPreset}
              onSelectCustom={() => {
                setCustomDateRange({
                  from: unix2date(currentStartAt),
                  to: unix2date(currentEndAt),
                })
                setOpenCustomDateRange(true)
              }}
            />
          </Field>

          <form.Field name="slug" validators={{ onChange: validateSlugFilter }}>
            {(field) => {
              const errors = toFieldErrors(field.state.meta.errors)
              return (
                <Field>
                  <FieldLabel id="access-export-slug-label">
                    {t('migrate.access_export.slug_label')}
                  </FieldLabel>
                  <DashboardFilters
                    filters={{ slug: field.state.value }}
                    debounce={0}
                    ariaLabelledby="access-export-slug-label"
                    onChange={(_, value) => field.handleChange(value)}
                  />
                  <FieldDescription>{t('migrate.access_export.slug_description')}</FieldDescription>
                  {errors.length > 0 ? <FieldError errors={errors} /> : null}
                </Field>
              )
            }}
          </form.Field>
        </FieldGroup>

        <Button type="submit" disabled={isExporting} aria-busy={isExporting}>
          {isExporting ? (
            <LoaderCircle aria-hidden="true" className="mr-2 size-4 motion-safe:animate-spin" />
          ) : (
            <Download aria-hidden="true" className="mr-2 size-4" />
          )}
          {t(isExporting ? 'migrate.access_export.exporting' : 'migrate.access_export.button')}
        </Button>
      </form>

      <AccessExportDateRangeDialog
        open={openCustomDateRange}
        onOpenChange={setOpenCustomDateRange}
        range={customDateRange}
        onSelect={(range) => {
          setCustomDateRange(range)
          if (!range.from || !range.to) return
          form.setFieldValue('startAt', date2unix(range.from, 'start'))
          form.setFieldValue('endAt', date2unix(range.to, 'end'))
          form.setFieldValue('datePreset', null)
          setOpenCustomDateRange(false)
        }}
      />
    </>
  )
}
