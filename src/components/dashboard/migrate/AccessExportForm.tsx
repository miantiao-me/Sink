import { useForm, useStore } from '@tanstack/react-form'
import { Download, LoaderCircle } from 'lucide-react'
import { useState } from 'react'
import type { DateRange } from 'react-day-picker'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import { createExportFilename } from '#shared/utils/export-file'
import { DashboardFilters } from '@/components/dashboard/Filters'
import { Button } from '@/components/ui/button'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { apiFetchText } from '@/lib/api'
import type { AnalysisDatePreset } from '@/lib/dashboard-query'
import { isAnalysisDatePreset } from '@/lib/dashboard-query'
import { saveAsCsv } from '@/lib/file'
import { computeDateRange, date2unix, shortDate, unix2date } from '@/lib/time'
import { makeZodValidator } from '@/lib/validation'

import { AccessExportDateRangeDialog } from './AccessExportDateRangeDialog'

const PRESET_LABEL_KEYS: Record<AnalysisDatePreset, string> = {
  today: 'dashboard.date_picker.today',
  'last-24h': 'dashboard.date_picker.last_24h',
  'this-week': 'dashboard.date_picker.this_week',
  'last-7d': 'dashboard.date_picker.last_7d',
  'this-month': 'dashboard.date_picker.this_month',
  'last-30d': 'dashboard.date_picker.last_30d',
  'last-90d': 'dashboard.date_picker.last_90d',
}

const validateSlugFilter = makeZodValidator(z.string().max(2048))

export function MigrateAccessExportForm() {
  const { t, i18n } = useTranslation()
  const [openCustomDateRange, setOpenCustomDateRange] = useState(false)
  const [customDateRange, setCustomDateRange] = useState<DateRange | undefined>()
  const [isExporting, setIsExporting] = useState(false)

  const [initialStart, initialEnd] = computeDateRange('last-7d')

  const form = useForm({
    defaultValues: {
      datePreset: 'last-7d' as AnalysisDatePreset | null,
      startAt: initialStart,
      endAt: initialEnd,
      slug: '',
    },
    onSubmit: async ({ value }) => {
      setIsExporting(true)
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
          description: error instanceof Error ? error.message : String(error),
        })
      } finally {
        setIsExporting(false)
      }
    },
  })

  const currentStartAt = useStore(form.store, (state) => state.values.startAt)
  const currentEndAt = useStore(form.store, (state) => state.values.endAt)
  const currentDatePreset = useStore(form.store, (state) => state.values.datePreset)

  const triggerText = currentDatePreset
    ? t(PRESET_LABEL_KEYS[currentDatePreset])
    : `${shortDate(currentStartAt, i18n.language)} - ${shortDate(currentEndAt, i18n.language)}`

  const handlePresetChange = (value: string | null) => {
    if (value === 'custom') {
      setCustomDateRange({
        from: unix2date(currentStartAt),
        to: unix2date(currentEndAt),
      })
      setOpenCustomDateRange(true)
      return
    }
    if (!isAnalysisDatePreset(value)) return
    const [startAt, endAt] = computeDateRange(value)
    form.setFieldValue('datePreset', value)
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
            <Select value={currentDatePreset ?? 'custom'} onValueChange={handlePresetChange}>
              <SelectTrigger id="access-export-date-range">
                <SelectValue>
                  <span className="truncate tabular-nums">{triggerText}</span>
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="today">{t('dashboard.date_picker.today')}</SelectItem>
                <SelectItem value="last-24h">{t('dashboard.date_picker.last_24h')}</SelectItem>
                <SelectSeparator />
                <SelectItem value="this-week">{t('dashboard.date_picker.this_week')}</SelectItem>
                <SelectItem value="last-7d">{t('dashboard.date_picker.last_7d')}</SelectItem>
                <SelectSeparator />
                <SelectItem value="this-month">{t('dashboard.date_picker.this_month')}</SelectItem>
                <SelectItem value="last-30d">{t('dashboard.date_picker.last_30d')}</SelectItem>
                <SelectSeparator />
                <SelectItem value="last-90d">{t('dashboard.date_picker.last_90d')}</SelectItem>
                <SelectSeparator />
                <SelectItem value="custom">{t('dashboard.date_picker.custom')}</SelectItem>
              </SelectContent>
            </Select>
          </Field>

          <form.Field name="slug" validators={{ onChange: validateSlugFilter }}>
            {(field) => {
              const errors = field.state.meta.errors
                .map((err) => (typeof err === 'string' ? { message: err } : null))
                .filter((item): item is { message: string } => item !== null)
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
