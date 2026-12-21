import { useForm, useStore } from '@tanstack/react-form'
import { Link, useNavigate } from '@tanstack/react-router'
import { addDays } from 'date-fns'
import { CalendarIcon, ExternalLink, Plus, Shuffle, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import { APP_CONFIG } from '#shared/config/app'
import { MAX_URL_LENGTH, nanoid, SlugSchema } from '#shared/schemas/link'
import { parseConfiguredDomains } from '#shared/utils/domain'
import {
  formatMaskedLinkPasswordPlaceholder,
  isMaskedLinkPassword,
} from '#shared/utils/link-password'
import { cleanTrackingParams } from '#shared/utils/url-clean'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'
import { getDashboardLinkDetailSearch } from '@/hooks/use-dashboard-route-state'
import { useDuplicateLink } from '@/hooks/use-duplicate-link'
import { apiFetch } from '@/lib/api'
import {
  createLinkFormInitialValues,
  getInitialLinkAdvancedSections,
  getLinkUrlValidationError,
  normalizeLinkFormSubmitPayload,
} from '@/lib/link-form'
import { cn } from '@/lib/utils'
import { makeZodValidator, toFieldErrors } from '@/lib/validation'
import { useAuthStore } from '@/stores/useAuthStore'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'
import type { DashboardLink, DashboardLinkFormData } from '@/types/dashboard-links'

import { CountrySelect } from './CountrySelect'
import { FieldSwitch } from './FieldSwitch'
import { ImageUploader } from './ImageUploader'
import type { TagsInputHandle } from './TagsInput'
import { TagsInput } from './TagsInput'
import { UtmBuilderModal } from './UtmBuilderModal'

const ALL_DOMAINS_VALUE = '__sink_all_domains__'
const RESERVED_SLUGS = new Set(APP_CONFIG.reserveSlug.map((slug) => slug.toLowerCase()))
const commentValidator = z.string().max(2048).optional()
const validateBaseSlug = makeZodValidator(SlugSchema)
const validateComment = makeZodValidator(commentValidator)
const EXPIRATION_PRESETS = [
  { key: '1d', days: 1 },
  { key: '7d', days: 7 },
  { key: '30d', days: 30 },
  { key: '1y', days: 365 },
] as const

function isFieldInvalid(meta: {
  isTouched: boolean
  isValid: boolean
  errors: unknown[]
}): boolean {
  return meta.isTouched && !meta.isValid && meta.errors.length > 0
}

function SectionTrigger({ label, count }: { label: string; count: number }) {
  return (
    <AccordionTrigger>
      <span className="flex items-center gap-2">
        {label}
        {count > 0 ? (
          <Badge variant="secondary" className="tabular-nums">
            {count}
          </Badge>
        ) : null}
      </span>
    </AccordionTrigger>
  )
}

export interface LinkEditorFormHandle {
  initializeRandomSlug: () => void
}

export interface LinkEditorFormProps {
  ref?: React.Ref<LinkEditorFormHandle>
  link: Partial<DashboardLink>
  isEdit: boolean
  formId: string
  onSuccess: (link: DashboardLink) => void
  onDirtyChange: (dirty: boolean) => void
  onSubmittingChange: (submitting: boolean) => void
}

export function LinkEditorForm({
  ref,
  link,
  isEdit,
  formId,
  onSuccess,
  onDirtyChange,
  onSubmittingChange,
}: LinkEditorFormProps) {
  const { t, i18n } = useTranslation()
  const navigate = useNavigate()
  const defaultDisableOg = useAuthStore((state) => state.disableOg)
  const defaultRedirectWithQuery = useAuthStore((state) => state.redirectWithQuery)
  const runtimeConfig = useRuntimeConfigStore((state) => state.config)

  const globalDefaults = useMemo(
    () => ({ disableOg: defaultDisableOg, redirectWithQuery: defaultRedirectWithQuery }),
    [defaultDisableOg, defaultRedirectWithQuery],
  )
  const generateSlug = useMemo(
    () => nanoid(runtimeConfig.slugDefaultLength),
    [runtimeConfig.slugDefaultLength],
  )

  const defaultValues = useMemo(
    () => createLinkFormInitialValues(link, globalDefaults),
    [link, globalDefaults],
  )

  const [utmBuilderOpen, setUtmBuilderOpen] = useState(false)
  const [datePickerOpen, setDatePickerOpen] = useState(false)
  const [advancedSections, setAdvancedSections] = useState<string[]>(() =>
    getInitialLinkAdvancedSections(link, globalDefaults),
  )
  const [aiSlugPending, setAiSlugPending] = useState(false)
  const [aiOgPending, setAiOgPending] = useState(false)
  const [geoError, setGeoError] = useState('')
  const tagsInputRef = useRef<TagsInputHandle | null>(null)

  const validateSlug = ({ value }: { value: string }) => {
    const baseError = validateBaseSlug({ value })
    if (baseError) return baseError
    if (!isEdit && value.trim() && RESERVED_SLUGS.has(value.trim().toLowerCase())) {
      return t('links.form.slug_reserved')
    }
    return undefined
  }

  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      try {
        const linkData = normalizeLinkFormSubmitPayload(value, isEdit, globalDefaults)
        const { link: savedLink, shortLink: responseShortLink } = await apiFetch<{
          link: DashboardLink
          shortLink?: string
        }>(isEdit ? '/api/link/edit' : '/api/link/create', {
          method: isEdit ? 'PUT' : 'POST',
          body: linkData,
        })
        onSuccess(savedLink)
        if (isEdit) {
          toast(t('links.update_success'))
        } else {
          const shortUrl =
            responseShortLink ||
            `${window.location.protocol}//${savedLink.domain || window.location.host}/${savedLink.slug}`
          let copied = false
          try {
            await navigator.clipboard.writeText(shortUrl)
            copied = true
          } catch {
            // A blocked clipboard must not turn a successful create into a failed save.
          }
          toast.success(copied ? t('links.create_and_copied') : t('links.create_success'), {
            description: shortUrl,
            action: {
              label: t('links.view_detail'),
              onClick: () => {
                void navigate({
                  to: '/dashboard/link',
                  search: getDashboardLinkDetailSearch(savedLink.slug),
                })
              },
            },
          })
        }
      } catch (error) {
        console.error(error)
        toast.error(isEdit ? t('links.update_failed') : t('links.create_failed'), {
          description: error instanceof Error ? error.message : String(error),
        })
      }
    },
  })

  const isSubmitting = useStore(form.store, (state) => state.isSubmitting)
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue)
  const currentSlug = useStore(form.store, (state) => state.values.slug || '')
  const currentUrl = useStore(form.store, (state) => state.values.url || '')

  useEffect(() => {
    onSubmittingChange(isSubmitting)
  }, [isSubmitting, onSubmittingChange])

  useEffect(() => {
    onDirtyChange(isDirty)
  }, [isDirty, onDirtyChange])

  useImperativeHandle(
    ref,
    () => ({
      initializeRandomSlug() {
        form.reset({
          ...form.state.values,
          slug: generateSlug(),
        })
      },
    }),
    [form, generateSlug],
  )

  const duplicateLink = useDuplicateLink(currentUrl, link.slug)
  const host = typeof window !== 'undefined' ? window.location.host : ''
  const protocol = typeof window !== 'undefined' ? window.location.protocol : 'https:'
  const shortDuplicateLink = duplicateLink
    ? `${protocol}//${duplicateLink.domain || host}/${duplicateLink.slug}`
    : ''

  const domainOptions = useMemo(() => {
    const configured = parseConfiguredDomains(runtimeConfig.domains)
    if (link.domain && !configured.includes(link.domain)) return [link.domain, ...configured]
    return configured
  }, [runtimeConfig.domains, link.domain])

  const [nowUnix] = useState(() => Math.floor(Date.now() / 1000))
  const isExpiredLink = Boolean(isEdit && link.expiration && link.expiration <= nowUnix)
  const linkProxyEnabled = Boolean(runtimeConfig.linkProxyEnabled)
  const [todayStart] = useState(() => {
    const d = new Date()
    d.setHours(0, 0, 0, 0)
    return d
  })

  const makeUrlValidator =
    (optional: boolean) =>
    ({ value }: { value: string }): string | undefined => {
      const error = getLinkUrlValidationError(value, MAX_URL_LENGTH, optional)
      if (!error) return undefined
      return t(`links.form.url_${error.kind}`, {
        length: 'length' in error ? error.length.toLocaleString(i18n.language) : '',
        max: MAX_URL_LENGTH.toLocaleString(i18n.language),
      })
    }

  const validateUrl = makeUrlValidator(false)
  const validateOptionalUrl = makeUrlValidator(true)

  const handleAiSlug = async () => {
    const url = form.getFieldValue('url')
    if (!url || aiSlugPending) return

    const original = form.getFieldValue('slug')
    setAiSlugPending(true)
    try {
      const result = await apiFetch<{ slug: string }>('/api/link/ai', { query: { url } })
      if (form.getFieldValue('url') === url && form.getFieldValue('slug') === original) {
        form.setFieldValue('slug', result.slug)
      }
    } catch (error) {
      console.error(error)
      toast.error(t('links.ai_slug_failed'), {
        description: error instanceof Error ? error.message : String(error),
      })
    } finally {
      setAiSlugPending(false)
    }
  }

  const handleAiOg = async () => {
    const url = form.getFieldValue('url')
    if (!url || aiOgPending) return

    const { title, description } = form.state.values
    setAiOgPending(true)
    try {
      const result = await apiFetch<{ title?: string; description?: string }>('/api/link/og-ai', {
        query: { url },
      })
      if (form.getFieldValue('url') !== url) return
      const nextTitle = form.getFieldValue('title') === title && result.title
      const nextDescription =
        form.getFieldValue('description') === description && result.description
      if (nextTitle) form.setFieldValue('title', nextTitle)
      if (nextDescription) form.setFieldValue('description', nextDescription)
      if (nextTitle || nextDescription) toast.success(t('links.ai_og_success'))
    } catch (error) {
      console.error(error)
      toast.error(t('links.ai_og_failed'), {
        description: error instanceof Error ? error.message : String(error),
      })
    } finally {
      setAiOgPending(false)
    }
  }

  const getGlobalBadge = (value: boolean, globalDefault: boolean) => ({
    label:
      value === globalDefault
        ? t('links.form.following_global')
        : t('links.form.overriding_global'),
    variant: (value === globalDefault ? 'secondary' : 'outline') as 'secondary' | 'outline',
  })

  const handleSubmitForm = async () => {
    if (tagsInputRef.current?.commit() === false) return

    // Validate geo-routing entries before submit so invalid URLs or partial rows open the section.
    const geoRows = form.getFieldValue('geo')
    const invalidGeoIndex = geoRows.findIndex((item) => {
      const country = item.country.trim()
      const url = item.url.trim()
      if (!country && !url) return false
      if (!country || !url) return true
      return Boolean(getLinkUrlValidationError(url, MAX_URL_LENGTH, false))
    })
    if (invalidGeoIndex !== -1) {
      setGeoError(t('links.form.geo_url_invalid'))
      if (!advancedSections.includes('geo')) {
        setAdvancedSections((prev) => [...prev, 'geo'])
      }
      requestAnimationFrame(() => {
        const element = document.getElementById(`${formId}-geo-url-${invalidGeoIndex}`)
        element?.scrollIntoView({ block: 'center' })
        element?.focus({ preventScroll: true })
      })
      return
    }
    setGeoError('')

    await form.handleSubmit()

    const fieldOrder = ['url', 'slug', 'comment', 'google', 'apple'] as const
    const firstInvalidField = fieldOrder.find((name) =>
      Boolean(form.getFieldMeta(name)?.errors.length),
    )
    if (
      (firstInvalidField === 'google' || firstInvalidField === 'apple') &&
      !advancedSections.includes('device')
    )
      setAdvancedSections((prev) => [...prev, 'device'])

    if (firstInvalidField) {
      requestAnimationFrame(() => {
        const element = document.getElementById(`${formId}-${firstInvalidField}`)
        element?.scrollIntoView({ block: 'center' })
        element?.focus({ preventScroll: true })
      })
    }
  }

  type GeoRoute = DashboardLinkFormData['geo'][number]
  const updateGeoRoute = (routes: GeoRoute[], index: number, patch: Partial<GeoRoute>) =>
    routes.map((route, routeIndex) => (routeIndex === index ? { ...route, ...patch } : route))

  return (
    <>
      <form
        id={formId}
        className="w-full space-y-6 px-1"
        aria-busy={isSubmitting}
        onSubmit={(event) => {
          event.preventDefault()
          void handleSubmitForm()
        }}
      >
        {runtimeConfig.previewMode ? (
          <p className="text-sm text-muted-foreground">{t('links.preview_mode_tip')}</p>
        ) : null}

        {isExpiredLink ? (
          <Alert>
            <AlertDescription>{t('links.form.expired_recovery')}</AlertDescription>
          </Alert>
        ) : null}

        <fieldset disabled={isSubmitting} className="space-y-6">
          <FieldGroup>
            <form.Field name="url" validators={{ onBlur: validateUrl, onSubmit: validateUrl }}>
              {(field) => {
                const clean = cleanTrackingParams(field.state.value.trim())
                const invalid = isFieldInvalid(field.state.meta)
                return (
                  <Field data-invalid={invalid}>
                    <div className="flex items-center justify-between gap-2">
                      <FieldLabel htmlFor={`${formId}-${field.name}`}>
                        {t('links.form.url')}
                      </FieldLabel>
                      <div className="flex items-center gap-1">
                        {clean.removedCount > 0 ? (
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="px-2 text-xs text-muted-foreground"
                            onClick={() => {
                              field.handleChange(clean.cleanedUrl)
                              toast.success(
                                t('links.form.cleaned_tracking', { count: clean.removedCount }),
                              )
                            }}
                          >
                            <Sparkles aria-hidden="true" className="size-3.5" />
                            {t('links.form.clean_tracking', { count: clean.removedCount })}
                          </Button>
                        ) : null}
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="px-3 text-xs"
                          aria-label={t('links.form.utm_builder')}
                          onClick={() => setUtmBuilderOpen(true)}
                        >
                          UTM
                        </Button>
                      </div>
                    </div>
                    <Input
                      id={`${formId}-${field.name}`}
                      name={field.name}
                      inputMode="url"
                      value={field.state.value}
                      aria-invalid={invalid || undefined}
                      placeholder="https://example.com"
                      autoComplete="off"
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                    {!invalid && duplicateLink ? (
                      <FieldDescription className="flex items-center gap-2">
                        <span>
                          {t('links.form.duplicate_url_hint', { shortLink: shortDuplicateLink })}
                        </span>
                        <Link
                          to="/dashboard/link"
                          search={getDashboardLinkDetailSearch(duplicateLink.slug)}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={t('links.form.duplicate_url_hint', {
                            shortLink: shortDuplicateLink,
                          })}
                          className="inline-flex shrink-0 items-center text-primary/80 no-underline hover:text-primary"
                        >
                          <ExternalLink aria-hidden="true" className="size-4" />
                        </Link>
                      </FieldDescription>
                    ) : !invalid ? (
                      <FieldDescription>
                        {t('links.form.url_description', {
                          max: MAX_URL_LENGTH.toLocaleString(i18n.language),
                        })}
                      </FieldDescription>
                    ) : null}
                    {invalid ? (
                      <FieldError errors={toFieldErrors(field.state.meta.errors)} />
                    ) : null}
                  </Field>
                )
              }}
            </form.Field>

            <form.Field name="slug" validators={{ onBlur: validateSlug, onSubmit: validateSlug }}>
              {(field) => {
                const invalid = isFieldInvalid(field.state.meta)
                return (
                  <Field data-invalid={invalid}>
                    <div className="flex items-center justify-between">
                      <FieldLabel htmlFor={`${formId}-${field.name}`}>
                        {t('links.form.slug')}
                      </FieldLabel>
                      {!isEdit ? (
                        <div className="flex space-x-2">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t('links.form.generate_random_slug')}
                            onClick={() => form.setFieldValue('slug', generateSlug())}
                          >
                            <Shuffle aria-hidden="true" className="size-4" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t('links.form.generate_ai_slug')}
                            disabled={aiSlugPending}
                            onClick={() => {
                              void handleAiSlug()
                            }}
                          >
                            <Sparkles
                              aria-hidden="true"
                              className={cn(
                                'size-4',
                                aiSlugPending && 'motion-safe:animate-bounce',
                              )}
                            />
                          </Button>
                        </div>
                      ) : null}
                    </div>
                    <Input
                      id={`${formId}-${field.name}`}
                      name={field.name}
                      value={field.state.value}
                      disabled={isEdit}
                      aria-invalid={invalid || undefined}
                      placeholder="my-short-link"
                      autoComplete="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                    {invalid ? (
                      <FieldError errors={toFieldErrors(field.state.meta.errors)} />
                    ) : null}
                  </Field>
                )
              }}
            </form.Field>

            {domainOptions.length > 0 ? (
              <form.Field name="domain">
                {(field) => (
                  <Field>
                    <FieldLabel htmlFor={`${formId}-${field.name}`}>
                      {t('links.form.domain_label')}
                    </FieldLabel>
                    <FieldDescription id={`${formId}-${field.name}-description`}>
                      {t('links.form.domain_description')}
                    </FieldDescription>
                    <Select
                      value={field.state.value || ALL_DOMAINS_VALUE}
                      onValueChange={(nextValue) => {
                        field.handleChange(
                          typeof nextValue === 'string' && nextValue !== ALL_DOMAINS_VALUE
                            ? nextValue
                            : '',
                        )
                      }}
                    >
                      <SelectTrigger
                        id={`${formId}-${field.name}`}
                        aria-describedby={`${formId}-${field.name}-description`}
                        className="w-full"
                      >
                        <SelectValue>
                          <span className="truncate">
                            {field.state.value || t('links.form.domain_all')}
                          </span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={ALL_DOMAINS_VALUE}>
                          {t('links.form.domain_all')}
                        </SelectItem>
                        {domainOptions.map((domain) => (
                          <SelectItem key={domain} value={domain}>
                            <span className="truncate">{domain}</span>
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              </form.Field>
            ) : null}

            <form.Field
              name="comment"
              validators={{ onBlur: validateComment, onSubmit: validateComment }}
            >
              {(field) => {
                const invalid = isFieldInvalid(field.state.meta)
                return (
                  <Field data-invalid={invalid}>
                    <FieldLabel htmlFor={`${formId}-${field.name}`}>
                      {t('links.form.comment')}
                    </FieldLabel>
                    <Textarea
                      id={`${formId}-${field.name}`}
                      name={field.name}
                      value={field.state.value}
                      aria-invalid={invalid || undefined}
                      onBlur={field.handleBlur}
                      onChange={(event) => field.handleChange(event.target.value)}
                    />
                    {invalid ? (
                      <FieldError errors={toFieldErrors(field.state.meta.errors)} />
                    ) : null}
                  </Field>
                )
              }}
            </form.Field>

            <form.Field name="tags">
              {(field) => (
                <TagsInput
                  ref={tagsInputRef}
                  value={field.state.value}
                  onChange={field.handleChange}
                />
              )}
            </form.Field>
          </FieldGroup>

          <Accordion
            multiple
            value={advancedSections}
            onValueChange={(value) => setAdvancedSections(value as string[])}
            className="w-full"
          >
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
              <AccordionContent className="px-1">
                <FieldGroup>
                  <form.Field name="redirectWithQuery">
                    {(field) => {
                      const badge = getGlobalBadge(field.state.value, defaultRedirectWithQuery)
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
                      const invalid = isFieldInvalid(field.state.meta)
                      return (
                        <Field data-invalid={invalid}>
                          <FieldLabel htmlFor={`${formId}-${field.name}`}>
                            {t('links.form.expiration')}
                          </FieldLabel>
                          <FieldDescription>
                            {t('links.form.expiration_description')}
                          </FieldDescription>
                          <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                            <PopoverTrigger
                              render={
                                <Button
                                  id={`${formId}-${field.name}`}
                                  type="button"
                                  variant="outline"
                                  className={cn(
                                    'w-full justify-start text-left',
                                    !field.state.value && 'text-muted-foreground',
                                  )}
                                >
                                  <CalendarIcon aria-hidden="true" className="mr-2 size-4" />
                                  {field.state.value
                                    ? field.state.value.toLocaleDateString(i18n.language)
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
                          {invalid ? (
                            <FieldError errors={toFieldErrors(field.state.meta.errors)} />
                          ) : null}
                        </Field>
                      )
                    }}
                  </form.Field>

                  <form.Field name="password">
                    {(field) => {
                      const masked = isMaskedLinkPassword(field.state.value)
                      return (
                        <Field>
                          <FieldLabel htmlFor={`${formId}-${field.name}`}>
                            {t('links.form.password_label')}
                          </FieldLabel>
                          <FieldDescription id={`${formId}-${field.name}-description`}>
                            {t('links.form.password_description')}
                          </FieldDescription>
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
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="og">
              <form.Subscribe
                selector={({ values }) =>
                  [
                    values.disableOg !== defaultDisableOg,
                    values.title?.trim(),
                    values.description?.trim(),
                    values.image?.trim(),
                    values.favicon?.trim(),
                  ].filter(Boolean).length
                }
              >
                {(count) => <SectionTrigger label={t('links.form.og_settings')} count={count} />}
              </form.Subscribe>
              <AccordionContent className="px-1">
                <FieldGroup>
                  <form.Field name="disableOg">
                    {(field) => {
                      const badge = getGlobalBadge(field.state.value, defaultDisableOg)
                      return (
                        <FieldSwitch
                          id={`${formId}-${field.name}`}
                          checked={!field.state.value}
                          onCheckedChange={(enabled) => field.handleChange(!enabled)}
                          label={t('links.form.disable_og_label')}
                          description={t('links.form.disable_og_description')}
                          badge={badge.label}
                          badgeVariant={badge.variant}
                        />
                      )
                    }}
                  </form.Field>

                  <form.Field name="title">
                    {(field) => (
                      <Field>
                        <div className="flex items-center justify-between">
                          <FieldLabel htmlFor={`${formId}-${field.name}`}>
                            {t('links.form.og_title')}
                          </FieldLabel>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={t('links.form.ai_og_generate')}
                            disabled={aiOgPending}
                            onClick={() => {
                              void handleAiOg()
                            }}
                          >
                            <Sparkles
                              aria-hidden="true"
                              className={cn('size-4', aiOgPending && 'motion-safe:animate-bounce')}
                            />
                          </Button>
                        </div>
                        <Input
                          id={`${formId}-${field.name}`}
                          name={field.name}
                          value={field.state.value}
                          placeholder={t('links.form.og_title_placeholder')}
                          autoComplete="off"
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.target.value)}
                        />
                      </Field>
                    )}
                  </form.Field>

                  <form.Field name="description">
                    {(field) => (
                      <Field>
                        <FieldLabel htmlFor={`${formId}-${field.name}`}>
                          {t('links.form.og_description')}
                        </FieldLabel>
                        <Textarea
                          id={`${formId}-${field.name}`}
                          name={field.name}
                          value={field.state.value}
                          placeholder={t('links.form.og_description_placeholder')}
                          onBlur={field.handleBlur}
                          onChange={(event) => field.handleChange(event.target.value)}
                        />
                      </Field>
                    )}
                  </form.Field>

                  <form.Field name="image">
                    {(field) => (
                      <Field>
                        <FieldLabel htmlFor={`${formId}-${field.name}`}>
                          {t('links.form.og_image')}
                        </FieldLabel>
                        <ImageUploader
                          value={field.state.value}
                          onChange={field.handleChange}
                          slug={currentSlug}
                          inputId={`${formId}-${field.name}`}
                        />
                      </Field>
                    )}
                  </form.Field>

                  <form.Field name="favicon">
                    {(field) => (
                      <Field>
                        <FieldLabel htmlFor={`${formId}-${field.name}`}>
                          {t('links.form.favicon')}
                        </FieldLabel>
                        <FieldDescription>{t('links.form.favicon_description')}</FieldDescription>
                        <ImageUploader
                          value={field.state.value}
                          onChange={field.handleChange}
                          slug={currentSlug}
                          inputId={`${formId}-${field.name}`}
                          kind="favicon"
                        />
                      </Field>
                    )}
                  </form.Field>
                </FieldGroup>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="device">
              <form.Subscribe
                selector={({ values }) =>
                  [values.google?.trim(), values.apple?.trim()].filter(Boolean).length
                }
              >
                {(count) => (
                  <SectionTrigger label={t('links.form.device_redirect')} count={count} />
                )}
              </form.Subscribe>
              <AccordionContent className="px-1">
                <FieldGroup>
                  <form.Field
                    name="google"
                    validators={{ onBlur: validateOptionalUrl, onSubmit: validateOptionalUrl }}
                  >
                    {(field) => {
                      const invalid = isFieldInvalid(field.state.meta)
                      return (
                        <Field data-invalid={invalid}>
                          <FieldLabel htmlFor={`${formId}-${field.name}`}>
                            {t('links.form.google_play')}
                          </FieldLabel>
                          <Input
                            id={`${formId}-${field.name}`}
                            name={field.name}
                            value={field.state.value}
                            placeholder="https://play.google.com/store/apps/…"
                            inputMode="url"
                            autoComplete="off"
                            aria-invalid={invalid || undefined}
                            onBlur={field.handleBlur}
                            onChange={(event) => field.handleChange(event.target.value)}
                          />
                          {invalid ? (
                            <FieldError errors={toFieldErrors(field.state.meta.errors)} />
                          ) : null}
                        </Field>
                      )
                    }}
                  </form.Field>

                  <form.Field
                    name="apple"
                    validators={{ onBlur: validateOptionalUrl, onSubmit: validateOptionalUrl }}
                  >
                    {(field) => {
                      const invalid = isFieldInvalid(field.state.meta)
                      return (
                        <Field data-invalid={invalid}>
                          <FieldLabel htmlFor={`${formId}-${field.name}`}>
                            {t('links.form.app_store')}
                          </FieldLabel>
                          <Input
                            id={`${formId}-${field.name}`}
                            name={field.name}
                            value={field.state.value}
                            placeholder="https://apps.apple.com/app/…"
                            inputMode="url"
                            autoComplete="off"
                            aria-invalid={invalid || undefined}
                            onBlur={field.handleBlur}
                            onChange={(event) => field.handleChange(event.target.value)}
                          />
                          {invalid ? (
                            <FieldError errors={toFieldErrors(field.state.meta.errors)} />
                          ) : null}
                        </Field>
                      )
                    }}
                  </form.Field>
                </FieldGroup>
              </AccordionContent>
            </AccordionItem>

            <AccordionItem value="geo">
              <form.Subscribe
                selector={({ values }) =>
                  values.geo.filter((item) => item.country.trim() && item.url.trim()).length
                }
              >
                {(count) => <SectionTrigger label={t('links.form.geo_routing')} count={count} />}
              </form.Subscribe>
              <AccordionContent className="px-1">
                <FieldGroup>
                  <form.Field name="geo">
                    {(field) => (
                      <div className="space-y-2">
                        {field.state.value.map((item, index) => (
                          <div
                            key={index}
                            className="flex flex-col gap-2 sm:flex-row sm:items-start"
                          >
                            <Field className="w-full sm:w-56">
                              <FieldLabel
                                htmlFor={`${formId}-geo-country-${index}`}
                                className="sr-only"
                              >
                                {t('links.form.select_country')}
                              </FieldLabel>
                              <CountrySelect
                                id={`${formId}-geo-country-${index}`}
                                value={item.country}
                                placeholder={t('links.form.select_country')}
                                searchPlaceholder={t('links.form.search_country')}
                                emptyText={t('links.form.no_country_found')}
                                onChange={(country) =>
                                  field.handleChange(
                                    updateGeoRoute(field.state.value, index, { country }),
                                  )
                                }
                              />
                            </Field>
                            <Field className="flex-1">
                              <FieldLabel
                                htmlFor={`${formId}-geo-url-${index}`}
                                className="sr-only"
                              >
                                {t('links.form.url')}
                              </FieldLabel>
                              <Input
                                id={`${formId}-geo-url-${index}`}
                                name={`geo.${index}.url`}
                                value={item.url}
                                inputMode="url"
                                placeholder="https://..."
                                autoComplete="off"
                                onChange={(event) =>
                                  field.handleChange(
                                    updateGeoRoute(field.state.value, index, {
                                      url: event.target.value,
                                    }),
                                  )
                                }
                              />
                            </Field>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              aria-label={t('common.delete')}
                              onClick={() =>
                                field.handleChange(
                                  field.state.value.filter((_, idx) => idx !== index),
                                )
                              }
                            >
                              <Trash2 aria-hidden="true" className="size-4 text-muted-foreground" />
                            </Button>
                          </div>
                        ))}
                        {geoError ? <FieldError>{geoError}</FieldError> : null}
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setGeoError('')
                            field.handleChange([...field.state.value, { country: '', url: '' }])
                          }}
                        >
                          <Plus aria-hidden="true" className="mr-2 size-4" />
                          {t('links.form.add_geo_route')}
                        </Button>
                      </div>
                    )}
                  </form.Field>
                </FieldGroup>
              </AccordionContent>
            </AccordionItem>
          </Accordion>
        </fieldset>
      </form>

      <UtmBuilderModal
        open={utmBuilderOpen}
        onOpenChange={setUtmBuilderOpen}
        idPrefix={formId}
        url={currentUrl}
        onApply={(nextUrl) => {
          form.setFieldValue('url', nextUrl)
          void form.validateField('url', 'blur')
        }}
      />
    </>
  )
}
