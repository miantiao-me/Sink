import { useForm, useStore } from '@tanstack/react-form'
import { Link } from '@tanstack/react-router'
import { CalendarIcon, ExternalLink, Plus, Shuffle, Sparkles, Trash2 } from 'lucide-react'
import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { z } from 'zod'

import { MAX_URL_LENGTH, nanoid, SlugSchema } from '#shared/schemas/link'
import { parseConfiguredDomains } from '#shared/utils/domain'
import {
  formatMaskedLinkPasswordPlaceholder,
  isMaskedLinkPassword,
} from '#shared/utils/link-password'
import { stripUrlQuery } from '#shared/utils/link-search'
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from '@/components/ui/accordion'
import { Alert, AlertDescription } from '@/components/ui/alert'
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
import { apiFetch } from '@/lib/api'
import {
  createLinkFormInitialValues,
  getInitialLinkAdvancedSections,
  getLinkUrlValidationError,
  normalizeLinkFormSubmitPayload,
} from '@/lib/link-form'
import { cn } from '@/lib/utils'
import { makeZodValidator } from '@/lib/validation'
import { useAuthStore } from '@/stores/useAuthStore'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'
import type {
  DashboardLink,
  DashboardLinkFormData,
  DashboardLinkSearchItem,
} from '@/types/dashboard-links'

import { CountrySelect } from './CountrySelect'
import { FieldSwitch } from './FieldSwitch'
import { ImageUploader } from './ImageUploader'
import type { TagsInputHandle } from './TagsInput'
import { TagsInput } from './TagsInput'
import { UtmBuilderModal } from './UtmBuilderModal'

const ALL_DOMAINS_VALUE = '__sink_all_domains__'
const commentValidator = z.string().max(500).optional()
const validateSlug = makeZodValidator(SlugSchema)
const validateComment = makeZodValidator(commentValidator)

function toFieldErrors(errors: unknown[]): Array<{ message: string }> {
  return errors
    .map((err) => {
      if (typeof err === 'string') return { message: err }
      if (err && typeof err === 'object' && 'message' in err && typeof err.message === 'string')
        return { message: err.message }
      return null
    })
    .filter((item): item is { message: string } => item !== null)
}

function isFieldInvalid(meta: {
  isTouched: boolean
  isValid: boolean
  errors: unknown[]
}): boolean {
  return meta.isTouched && !meta.isValid && meta.errors.length > 0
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
  const [duplicateResult, setDuplicateResult] = useState<{
    url: string
    item?: DashboardLinkSearchItem
  }>({ url: '' })
  const tagsInputRef = useRef<TagsInputHandle | null>(null)

  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      try {
        const linkData = normalizeLinkFormSubmitPayload(value, isEdit, globalDefaults)
        const { link: savedLink } = await apiFetch<{ link: DashboardLink }>(
          isEdit ? '/api/link/edit' : '/api/link/create',
          {
            method: isEdit ? 'PUT' : 'POST',
            body: linkData,
          },
        )
        onSuccess(savedLink)
        toast(isEdit ? t('links.update_success') : t('links.create_success'))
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

  useEffect(() => {
    const trimmed = currentUrl.trim()
    if (!trimmed) return

    let cancelled = false
    const timer = setTimeout(() => {
      const targetUrl = stripUrlQuery(trimmed)
      if (!targetUrl) return
      void apiFetch<DashboardLinkSearchItem[]>('/api/link/search', {
        method: 'POST',
        body: { url: targetUrl, limit: 20 },
      })
        .then((matches) => {
          if (cancelled) return
          const found = matches.find((item) => item.slug !== link.slug)
          setDuplicateResult({ url: currentUrl, item: found })
        })
        .catch((error) => {
          if (!cancelled) console.error(error)
        })
    }, 300)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [currentUrl, link.slug])

  const duplicateLink = duplicateResult.url === currentUrl ? duplicateResult.item : undefined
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

    setAiSlugPending(true)
    try {
      const result = await apiFetch<{ slug: string }>('/api/link/ai', { query: { url } })
      form.setFieldValue('slug', result.slug)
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

    setAiOgPending(true)
    try {
      const result = await apiFetch<{ title?: string; description?: string }>('/api/link/og-ai', {
        query: { url },
      })
      if (result.title) form.setFieldValue('title', result.title)
      if (result.description) form.setFieldValue('description', result.description)
      toast.success(t('links.ai_og_success'))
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
                const invalid = isFieldInvalid(field.state.meta)
                return (
                  <Field data-invalid={invalid}>
                    <div className="flex items-center justify-between">
                      <FieldLabel htmlFor={`${formId}-${field.name}`}>
                        {t('links.form.url')}
                      </FieldLabel>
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
              <AccordionTrigger>{t('links.form.link_settings')}</AccordionTrigger>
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
                          {field.state.value ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              onClick={() => field.handleChange(undefined)}
                            >
                              {t('links.form.clear_expiration')}
                            </Button>
                          ) : null}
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
              <AccordionTrigger>{t('links.form.og_settings')}</AccordionTrigger>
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
              <AccordionTrigger>{t('links.form.device_redirect')}</AccordionTrigger>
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
              <AccordionTrigger>{t('links.form.geo_routing')}</AccordionTrigger>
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
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() =>
                            field.handleChange([...field.state.value, { country: '', url: '' }])
                          }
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
