import { useStore } from '@tanstack/react-form'
import { Link, useNavigate } from '@tanstack/react-router'
import { ExternalLink, Shuffle, Sparkles } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { z } from 'zod'

import { MAX_URL_LENGTH, nanoid, SlugSchema } from '#shared/schemas/link'
import { toast } from '#shared/utils/browser-toast'
import { buildShortUrl, parseConfiguredDomains } from '#shared/utils/domain'
import { chooseSlug } from '#shared/utils/reserved-slugs'
import { cleanTrackingParams } from '#shared/utils/url-clean'
import { DomainFilter } from '@/components/dashboard/DomainFilter'
import { Accordion } from '@/components/ui/accordion'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { getDashboardLinkDetailSearch } from '@/hooks/use-dashboard-route-state'
import { useDuplicateLink } from '@/hooks/use-duplicate-link'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { copyToClipboard } from '@/lib/clipboard'
import { getFormatLocale } from '@/lib/i18n'
import {
  createDuplicateLinkValues,
  createLinkFormInitialValues,
  getInitialLinkAdvancedSections,
  getLinkUrlValidationError,
  normalizeLinkFormSubmitPayload,
} from '@/lib/link-form'
import { cn } from '@/lib/utils'
import { isInvalid, makeZodValidator, toFieldErrors } from '@/lib/validation'
import { useAuthStore } from '@/stores/useAuthStore'
import { useRuntimeConfigStore } from '@/stores/useRuntimeConfigStore'
import type { DashboardLink } from '@/types/dashboard-links'

import { LinkAccessFields } from './LinkAccessFields'
import { LinkDeviceRedirectSection } from './LinkDeviceRedirectSection'
import { createGeoRow, type LinkEditorFormValues, useLinkEditorForm } from './LinkEditorShared'
import { LinkGeoRoutingSection } from './LinkGeoRoutingSection'
import { LinkOgSection } from './LinkOgSection'
import { LinkSettingsSection } from './LinkSettingsSection'
import type { TagsInputHandle } from './TagsInput'
import { TagsInput } from './TagsInput'
import { useLinkAiAssist } from './use-link-ai-assist'
import { UtmBuilderModal } from './UtmBuilderModal'

const validateBaseSlug = makeZodValidator(SlugSchema)
const validateComment = makeZodValidator(z.string().max(2048).optional())

export interface LinkEditorFormProps {
  link: Partial<DashboardLink>
  duplicateOf?: DashboardLink
  isEdit: boolean
  formId: string
  onSuccess: (link: DashboardLink) => void
  onDirtyChange: (dirty: boolean) => void
  onSubmittingChange: (submitting: boolean) => void
}

export function LinkEditorForm({
  link: editedLink,
  duplicateOf,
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

  const [link] = useState(() => (duplicateOf ? createDuplicateLinkValues(duplicateOf) : editedLink))

  const globalDefaults = useMemo(
    () => ({ disableOg: defaultDisableOg, redirectWithQuery: defaultRedirectWithQuery }),
    [defaultDisableOg, defaultRedirectWithQuery],
  )
  const generateSlug = useMemo(
    () => () => chooseSlug(nanoid(runtimeConfig.slugDefaultLength), runtimeConfig.reservedSlugs),
    [runtimeConfig.slugDefaultLength, runtimeConfig.reservedSlugs],
  )

  const [initialValues] = useState<LinkEditorFormValues>(() => {
    const base = createLinkFormInitialValues(link, globalDefaults)
    return {
      ...base,
      slug: !isEdit && !base.slug ? generateSlug() : base.slug,
      geo: base.geo.map((row) => createGeoRow(row.country, row.url)),
    }
  })

  const [utmBuilderOpen, setUtmBuilderOpen] = useState(false)
  const [advancedSections, setAdvancedSections] = useState<string[]>(() =>
    getInitialLinkAdvancedSections(duplicateOf ?? link, globalDefaults),
  )
  const [geoError, setGeoError] = useState('')
  const tagsInputRef = useRef<TagsInputHandle | null>(null)

  const validateSlug = ({ value }: { value: string }) => {
    const baseError = validateBaseSlug({ value })
    if (baseError) return baseError
    const slug = value.trim()
    if (
      duplicateOf &&
      (runtimeConfig.caseSensitive ? slug : slug.toLowerCase()) === duplicateOf.slug
    ) {
      return t('links.form.duplicate_slug_error')
    }
    if (!isEdit && runtimeConfig.reservedSlugs.includes(slug.toLowerCase())) {
      return t('links.form.slug_reserved')
    }
    return undefined
  }

  const form = useLinkEditorForm(initialValues, async (value) => {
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
        toast.success(t('links.update_success'))
      } else {
        const shortUrl =
          responseShortLink ||
          buildShortUrl(window.location.origin, savedLink.slug, savedLink.domain)
        const copied = await copyToClipboard(shortUrl)
        toast.success(copied ? t('links.create_and_copied') : t('links.create_success'), {
          description: shortUrl,
          duration: 6000,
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
        description: getApiErrorMessage(error),
      })
    }
  })

  const { aiSlugPending, aiOgPending, handleAiSlug, handleAiOg } = useLinkAiAssist({
    getUrl: () => form.getFieldValue('url'),
    getSlug: () => form.getFieldValue('slug'),
    setSlug: (slug) => form.setFieldValue('slug', slug),
    getOgMeta: () => ({
      title: form.getFieldValue('title'),
      description: form.getFieldValue('description'),
    }),
    setTitle: (title) => form.setFieldValue('title', title),
    setDescription: (description) => form.setFieldValue('description', description),
  })

  const isSubmitting = useStore(form.store, (state) => state.isSubmitting)
  const isDirty = useStore(form.store, (state) => !state.isDefaultValue)
  const needsPassword = useStore(form.store, ({ values }) =>
    Boolean(duplicateOf?.password && !values.password),
  )
  const sharesImages = useStore(form.store, ({ values }) =>
    Boolean(
      duplicateOf &&
      [duplicateOf.image, duplicateOf.favicon].some(
        (url) =>
          url?.startsWith('/_assets/images/') && (url === values.image || url === values.favicon),
      ),
    ),
  )
  const currentSlug = useStore(form.store, (state) => state.values.slug || '')
  const currentUrl = useStore(form.store, (state) => state.values.url || '')

  useEffect(() => {
    onSubmittingChange(isSubmitting)
  }, [isSubmitting, onSubmittingChange])

  useEffect(() => {
    onDirtyChange(isDirty)
  }, [isDirty, onDirtyChange])

  const duplicateLink = useDuplicateLink(currentUrl, duplicateOf?.slug ?? link.slug)
  const host = typeof window !== 'undefined' ? window.location.host : ''
  const protocol = typeof window !== 'undefined' ? window.location.protocol : 'https:'
  const shortDuplicateLink = duplicateLink
    ? buildShortUrl(`${protocol}//${host}`, duplicateLink.slug, duplicateLink.domain)
    : ''

  const hasDomainOptions = useMemo(
    () => Boolean(link.domain || parseConfiguredDomains(runtimeConfig.domains).length),
    [runtimeConfig.domains, link.domain],
  )

  const [nowUnix] = useState(() => Math.floor(Date.now() / 1000))
  const isExpiredLink = Boolean(isEdit && link.expiration && link.expiration <= nowUnix)
  const linkProxyEnabled = Boolean(runtimeConfig.linkProxyEnabled)

  const makeUrlValidator =
    (optional: boolean) =>
    ({ value }: { value: string }): string | undefined => {
      const error = getLinkUrlValidationError(value, MAX_URL_LENGTH, optional)
      if (!error) return undefined
      return t(`links.form.url_${error.kind}`, {
        length:
          'length' in error ? error.length.toLocaleString(getFormatLocale(i18n.language)) : '',
        max: MAX_URL_LENGTH.toLocaleString(getFormatLocale(i18n.language)),
      })
    }

  const validateUrl = makeUrlValidator(false)
  const validateOptionalUrl = makeUrlValidator(true)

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

    const fieldOrder = ['url', 'slug', 'expiration', 'comment', 'google', 'apple'] as const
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

  return (
    <>
      <form
        id={formId}
        className="w-full min-w-0 space-y-4"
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

        {sharesImages ? (
          <Alert>
            <AlertDescription>{t('links.form.duplicate_image_notice')}</AlertDescription>
          </Alert>
        ) : null}

        {needsPassword ? (
          <Alert>
            <AlertDescription>{t('links.form.duplicate_password_notice')}</AlertDescription>
          </Alert>
        ) : null}

        <fieldset disabled={isSubmitting} className="min-w-0 space-y-4">
          <FieldGroup className="gap-4">
            <form.Field name="url" validators={{ onBlur: validateUrl, onSubmit: validateUrl }}>
              {(field) => {
                const clean = cleanTrackingParams(field.state.value.trim())
                const invalid = isInvalid(field)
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
                            size="xs"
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
                          size="xs"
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
                          max: MAX_URL_LENGTH.toLocaleString(getFormatLocale(i18n.language)),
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
                const invalid = isInvalid(field)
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

            {hasDomainOptions ? (
              <form.Field name="domain">
                {(field) => (
                  <Field className="gap-2">
                    <FieldContent>
                      <FieldLabel htmlFor={`${formId}-${field.name}`}>
                        {t('links.form.domain_label')}
                      </FieldLabel>
                      <FieldDescription id={`${formId}-${field.name}-description`}>
                        {t('links.form.domain_description')}
                      </FieldDescription>
                    </FieldContent>
                    <DomainFilter
                      id={`${formId}-${field.name}`}
                      value={field.state.value || undefined}
                      onChange={(next) => field.handleChange(next ?? '')}
                      ariaDescribedby={`${formId}-${field.name}-description`}
                      allLabel={t('links.form.domain_all')}
                      triggerClass="w-full sm:w-full"
                    />
                  </Field>
                )}
              </form.Field>
            ) : null}

            <LinkAccessFields form={form} formId={formId} />
            <form.Field
              name="comment"
              validators={{ onBlur: validateComment, onSubmit: validateComment }}
            >
              {(field) => {
                const invalid = isInvalid(field)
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
            <LinkSettingsSection
              form={form}
              formId={formId}
              defaultRedirectWithQuery={defaultRedirectWithQuery}
              linkProxyEnabled={linkProxyEnabled}
            />
            <LinkOgSection
              form={form}
              formId={formId}
              currentSlug={currentSlug}
              defaultDisableOg={defaultDisableOg}
              aiOgPending={aiOgPending}
              onAiOg={() => {
                void handleAiOg()
              }}
            />
            <LinkDeviceRedirectSection
              form={form}
              formId={formId}
              validateOptionalUrl={validateOptionalUrl}
            />
            <LinkGeoRoutingSection
              form={form}
              formId={formId}
              geoError={geoError}
              onClearGeoError={() => setGeoError('')}
            />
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
