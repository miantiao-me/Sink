import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { parseQuery, parseURL, withQuery } from 'ufo'

import { UrlSchema } from '#shared/schemas/link'
import { toast } from '#shared/utils/browser-toast'
import { Field, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'

interface UtmValues {
  source: string
  medium: string
  campaign: string
  term: string
  content: string
}

function getQueryValue(value: string | string[] | undefined): string {
  return Array.isArray(value) ? (value[0] ?? '') : (value ?? '')
}

function parseInitialUtmValues(url: string): UtmValues {
  const result = UrlSchema.safeParse(url)
  if (!result.success) return { source: '', medium: '', campaign: '', term: '', content: '' }
  const { search } = parseURL(result.data)
  const query = parseQuery(search)
  return {
    source: getQueryValue(query.utm_source),
    medium: getQueryValue(query.utm_medium),
    campaign: getQueryValue(query.utm_campaign),
    term: getQueryValue(query.utm_term),
    content: getQueryValue(query.utm_content),
  }
}

function normalizeUtmValue(value: string): string | undefined {
  const trimmed = value.trim()
  return trimmed || undefined
}

export interface UtmBuilderFormProps {
  url: string
  formId: string
  onApply: (url: string) => void
  onCanApplyChange: (canApply: boolean) => void
}

export function UtmBuilderForm({ url, formId, onApply, onCanApplyChange }: UtmBuilderFormProps) {
  const { t } = useTranslation()
  const [utm, setUtm] = useState<UtmValues>(() => parseInitialUtmValues(url))

  const validatedUrl = useMemo(() => {
    const result = UrlSchema.safeParse(url)
    return result.success ? result.data : undefined
  }, [url])

  const previewUrl = useMemo(() => {
    if (!validatedUrl) return ''
    return withQuery(validatedUrl, {
      utm_source: normalizeUtmValue(utm.source),
      utm_medium: normalizeUtmValue(utm.medium),
      utm_campaign: normalizeUtmValue(utm.campaign),
      utm_term: normalizeUtmValue(utm.term),
      utm_content: normalizeUtmValue(utm.content),
    })
  }, [validatedUrl, utm])

  const validatedPreviewUrl = useMemo(() => {
    if (!previewUrl) return undefined
    const result = UrlSchema.safeParse(previewUrl)
    return result.success ? result.data : undefined
  }, [previewUrl])

  const canApply = Boolean(validatedUrl && validatedPreviewUrl)

  useEffect(() => {
    onCanApplyChange(canApply)
  }, [canApply, onCanApplyChange])

  return (
    <form
      id={formId}
      className="w-full"
      onSubmit={(event) => {
        event.preventDefault()
        if (!validatedPreviewUrl) {
          toast.error(t('links.form.utm_invalid_url'))
          return
        }
        onApply(validatedPreviewUrl)
      }}
      onReset={(event) => {
        event.preventDefault()
        setUtm({ source: '', medium: '', campaign: '', term: '', content: '' })
      }}
    >
      <div className="w-full space-y-5 px-1">
        <FieldGroup>
          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${formId}-utm-source`}>{t('links.form.utm_source')}</FieldLabel>
              <Input
                id={`${formId}-utm-source`}
                name="utm_source"
                value={utm.source}
                onChange={(event) => setUtm((prev) => ({ ...prev, source: event.target.value }))}
                placeholder="newsletter"
                autoComplete="off"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor={`${formId}-utm-medium`}>{t('links.form.utm_medium')}</FieldLabel>
              <Input
                id={`${formId}-utm-medium`}
                name="utm_medium"
                value={utm.medium}
                onChange={(event) => setUtm((prev) => ({ ...prev, medium: event.target.value }))}
                placeholder="email"
                autoComplete="off"
              />
            </Field>
          </div>

          <Field>
            <FieldLabel htmlFor={`${formId}-utm-campaign`}>
              {t('links.form.utm_campaign')}
            </FieldLabel>
            <Input
              id={`${formId}-utm-campaign`}
              name="utm_campaign"
              value={utm.campaign}
              onChange={(event) => setUtm((prev) => ({ ...prev, campaign: event.target.value }))}
              placeholder="spring_sale"
              autoComplete="off"
            />
          </Field>

          <div className="grid gap-4 md:grid-cols-2">
            <Field>
              <FieldLabel htmlFor={`${formId}-utm-term`}>{t('links.form.utm_term')}</FieldLabel>
              <Input
                id={`${formId}-utm-term`}
                name="utm_term"
                value={utm.term}
                onChange={(event) => setUtm((prev) => ({ ...prev, term: event.target.value }))}
                placeholder="running-shoes"
                autoComplete="off"
              />
            </Field>

            <Field>
              <FieldLabel htmlFor={`${formId}-utm-content`}>
                {t('links.form.utm_content')}
              </FieldLabel>
              <Input
                id={`${formId}-utm-content`}
                name="utm_content"
                value={utm.content}
                onChange={(event) => setUtm((prev) => ({ ...prev, content: event.target.value }))}
                placeholder="hero_button"
                autoComplete="off"
              />
            </Field>
          </div>

          <Field>
            <div className="space-y-2">
              <FieldLabel>{t('links.form.utm_preview')}</FieldLabel>
              <div
                dir={previewUrl ? 'ltr' : undefined}
                className={cn(
                  'rounded-md border bg-muted/50 p-3 font-mono text-xs/5 break-all sm:text-sm',
                  !previewUrl && 'text-muted-foreground',
                  previewUrl && 'rtl:text-right',
                )}
              >
                {previewUrl || t('links.form.utm_invalid_url')}
              </div>
            </div>
          </Field>
        </FieldGroup>
      </div>
    </form>
  )
}
