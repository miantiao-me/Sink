import { useForm } from '@tanstack/react-form'
import { addDays } from 'date-fns'
import { ChevronDown, LoaderCircle, Shuffle, Sparkles } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import { APP_CONFIG, DEFAULT_MAX_URL_LENGTH, DEFAULT_SLUG_LENGTH } from '#shared/config/app'
import { type Link, nanoid } from '#shared/schemas/link'
import { parseConfiguredDomains } from '#shared/utils/domain'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { createLink, formatSinkError, generateAiSlug, SinkApiError } from '~/lib/client'
import { copyTextToClipboard } from '~/lib/clipboard'
import type { MessageKey, Translator } from '~/lib/i18n'
import { broadcastLinkMutated } from '~/lib/messages'
import type { InstanceProfile } from '~/lib/storage'
import { buildShortUrl, isShortenableTabUrl } from '~/lib/url'

const RESERVED_SLUGS = new Set<string>(APP_CONFIG.reserveSlug.map((slug) => slug.toLowerCase()))

type ExpirationPreset = 'never' | '1d' | '7d' | '30d'
type AiSlugState = 'idle' | 'loading' | 'unavailable'

const EXPIRATION_DAYS: Record<Exclude<ExpirationPreset, 'never'>, number> = {
  '1d': 1,
  '7d': 7,
  '30d': 30,
}

const EXPIRATION_LABEL_KEYS: Record<ExpirationPreset, MessageKey> = {
  never: 'popup.form.exp_never',
  '1d': 'popup.form.exp_1d',
  '7d': 'popup.form.exp_7d',
  '30d': 'popup.form.exp_30d',
}

function resolveExpirationUnix(preset: ExpirationPreset): number | undefined {
  if (preset === 'never') return undefined
  return Math.floor(addDays(new Date(), EXPIRATION_DAYS[preset]).getTime() / 1000)
}

function parseTagsInput(raw: string): string[] {
  return [
    ...new Set(
      raw
        .split(',')
        .map((tag) => tag.trim().toLowerCase())
        .filter(Boolean),
    ),
  ].slice(0, 10)
}

export interface QuickShortenFormProps {
  instance: InstanceProfile
  initialUrl: string
  autoCopy: boolean
  t: Translator
  onCreated: (result: { link: Link; shortUrl: string; copied: boolean }) => void
}

export function QuickShortenForm({
  instance,
  initialUrl,
  autoCopy,
  t,
  onCreated,
}: QuickShortenFormProps) {
  const formId = useId()
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [aiState, setAiState] = useState<AiSlugState>('idle')
  const [submitError, setSubmitError] = useState<string | null>(null)

  const maxUrlLength = instance.cachedConfig?.maxUrlLength ?? DEFAULT_MAX_URL_LENGTH
  const slugLength = instance.cachedConfig?.slugDefaultLength ?? DEFAULT_SLUG_LENGTH
  const configuredDomains = parseConfiguredDomains(instance.cachedConfig?.domains)

  function validateUrl(raw: string): string | undefined {
    const trimmed = raw.trim()
    if (!trimmed || !isShortenableTabUrl(trimmed)) return t('popup.validation.url_required')
    if (trimmed.length > maxUrlLength) {
      return t('popup.validation.url_too_long', { max: maxUrlLength })
    }
    return undefined
  }

  function validateSlug(raw: string): string | undefined {
    const trimmed = raw.trim()
    if (!trimmed) return undefined
    if (!APP_CONFIG.slugRegex.test(trimmed)) return t('popup.validation.slug_invalid')
    if (RESERVED_SLUGS.has(trimmed.toLowerCase())) return t('popup.validation.slug_reserved')
    return undefined
  }

  const form = useForm({
    defaultValues: {
      url: initialUrl,
      slug: '',
      domain: instance.defaultDomain ?? '',
      tags: '',
      comment: '',
      expiration: 'never' as ExpirationPreset,
    },
    onSubmit: async ({ value }) => {
      setSubmitError(null)
      try {
        const domain = value.domain && value.domain !== '__default__' ? value.domain : undefined
        const tags = parseTagsInput(value.tags)
        const response = await createLink(instance, {
          url: value.url.trim(),
          slug: value.slug.trim() || undefined,
          domain,
          comment: value.comment.trim() || undefined,
          tags: tags.length ? tags : undefined,
          expiration: resolveExpirationUnix(value.expiration),
        })

        const shortUrl =
          response.shortLink ||
          buildShortUrl(instance.origin, response.link.slug, response.link.domain)
        const copied = autoCopy ? await copyTextToClipboard(shortUrl) : false
        broadcastLinkMutated(instance.origin)
        onCreated({ link: response.link, shortUrl, copied })
      } catch (error) {
        setSubmitError(formatSinkError(error, t))
      }
    },
  })

  async function handleGenerateAiSlug(): Promise<void> {
    const currentUrl = form.getFieldValue('url').trim()
    const urlError = validateUrl(currentUrl)
    if (urlError) {
      toast.error(urlError)
      return
    }

    setAiState('loading')
    try {
      const result = await generateAiSlug(instance, currentUrl)
      if (result.slug) form.setFieldValue('slug', result.slug)
      setAiState('idle')
    } catch (error) {
      if (error instanceof SinkApiError && error.code === 'not_implemented') {
        setAiState('unavailable')
        toast.info(t('popup.form.ai_unavailable'))
        return
      }
      setAiState('idle')
      toast.error(formatSinkError(error, t))
    }
  }

  return (
    <form
      noValidate
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault()
        event.stopPropagation()
        void form.handleSubmit()
      }}
    >
      <FieldGroup className="gap-3">
        <form.Field
          name="url"
          validators={{
            onBlur: ({ value }) => validateUrl(value),
            onSubmit: ({ value }) => validateUrl(value),
          }}
        >
          {(field) => {
            const showError =
              (field.state.meta.isTouched || form.state.submissionAttempts > 0) &&
              field.state.meta.errors.length > 0
            const errorId = `${formId}-url-error`
            return (
              <Field className="gap-1.5" data-invalid={showError || undefined}>
                <FieldLabel htmlFor={`${formId}-url`}>{t('popup.form.url')}</FieldLabel>
                <Input
                  id={`${formId}-url`}
                  type="url"
                  inputMode="url"
                  placeholder={t('popup.form.url_placeholder')}
                  value={field.state.value}
                  aria-invalid={showError}
                  aria-describedby={showError ? errorId : undefined}
                  onBlur={field.handleBlur}
                  onChange={(e) => field.handleChange(e.target.value)}
                />
                {showError ? (
                  <FieldError id={errorId}>{String(field.state.meta.errors[0])}</FieldError>
                ) : null}
              </Field>
            )
          }}
        </form.Field>

        <form.Field
          name="slug"
          validators={{
            onBlur: ({ value }) => validateSlug(value),
            onSubmit: ({ value }) => validateSlug(value),
          }}
        >
          {(field) => {
            const showError =
              (field.state.meta.isTouched || form.state.submissionAttempts > 0) &&
              field.state.meta.errors.length > 0
            const errorId = `${formId}-slug-error`
            return (
              <Field className="gap-1.5" data-invalid={showError || undefined}>
                <FieldLabel htmlFor={`${formId}-slug`}>{t('popup.form.slug')}</FieldLabel>
                <div className="flex items-center gap-1.5">
                  <Input
                    id={`${formId}-slug`}
                    className="font-mono"
                    spellCheck={false}
                    autoComplete="off"
                    placeholder={t('popup.form.slug_placeholder')}
                    value={field.state.value}
                    aria-invalid={showError}
                    aria-describedby={showError ? errorId : undefined}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                  <Tooltip>
                    <TooltipTrigger
                      render={
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          aria-label={t('popup.form.random_slug')}
                          onClick={() => form.setFieldValue('slug', nanoid(slugLength)())}
                        />
                      }
                    >
                      <Shuffle className="size-3.5" aria-hidden="true" />
                    </TooltipTrigger>
                    <TooltipContent>{t('popup.form.random_slug')}</TooltipContent>
                  </Tooltip>
                  {aiState !== 'unavailable' ? (
                    <Tooltip>
                      <TooltipTrigger
                        render={
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            disabled={aiState === 'loading'}
                            aria-label={t('popup.form.ai_slug')}
                            onClick={() => {
                              void handleGenerateAiSlug()
                            }}
                          />
                        }
                      >
                        {aiState === 'loading' ? (
                          <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Sparkles className="size-3.5" aria-hidden="true" />
                        )}
                      </TooltipTrigger>
                      <TooltipContent>{t('popup.form.ai_slug')}</TooltipContent>
                    </Tooltip>
                  ) : null}
                </div>
                {showError ? (
                  <FieldError id={errorId}>{String(field.state.meta.errors[0])}</FieldError>
                ) : null}
              </Field>
            )
          }}
        </form.Field>
      </FieldGroup>

      <Collapsible open={optionsOpen} onOpenChange={setOptionsOpen}>
        <CollapsibleTrigger
          render={
            <Button
              type="button"
              variant="ghost"
              size="xs"
              className="w-full justify-between px-1 text-muted-foreground"
            />
          }
        >
          <span>{t('popup.form.options')}</span>
          <ChevronDown
            className={cn(
              'size-3.5 transition-transform duration-150',
              optionsOpen && 'rotate-180',
            )}
            aria-hidden="true"
          />
        </CollapsibleTrigger>
        <CollapsibleContent className="pt-2">
          <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/25 p-2.5">
            {configuredDomains.length > 0 ? (
              <form.Field name="domain">
                {(field) => (
                  <Field className="gap-1">
                    <FieldLabel htmlFor={`${formId}-domain`} className="text-xs">
                      {t('popup.form.domain')}
                    </FieldLabel>
                    <Select
                      value={field.state.value || '__default__'}
                      onValueChange={(value) =>
                        field.handleChange(!value || value === '__default__' ? '' : value)
                      }
                    >
                      <SelectTrigger id={`${formId}-domain`} size="sm" className="w-full">
                        <SelectValue>
                          <span className="truncate">{field.state.value || t('common.none')}</span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__default__">{t('common.none')}</SelectItem>
                        {configuredDomains.map((domain) => (
                          <SelectItem key={domain} value={domain}>
                            {domain}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              </form.Field>
            ) : null}

            <div className="grid grid-cols-2 gap-2">
              <form.Field name="tags">
                {(field) => (
                  <Field className="gap-1">
                    <FieldLabel htmlFor={`${formId}-tags`} className="text-xs">
                      {t('popup.form.tags')}
                    </FieldLabel>
                    <Input
                      id={`${formId}-tags`}
                      className="h-8 text-xs"
                      placeholder={t('popup.form.tags_placeholder')}
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.value)}
                    />
                  </Field>
                )}
              </form.Field>

              <form.Field name="expiration">
                {(field) => (
                  <Field className="gap-1">
                    <FieldLabel htmlFor={`${formId}-expiration`} className="text-xs">
                      {t('popup.form.expiration')}
                    </FieldLabel>
                    <Select
                      value={field.state.value}
                      onValueChange={(value) => {
                        if (value) field.handleChange(value as ExpirationPreset)
                      }}
                    >
                      <SelectTrigger id={`${formId}-expiration`} size="sm" className="w-full">
                        <SelectValue>
                          <span className="truncate">
                            {t(EXPIRATION_LABEL_KEYS[field.state.value])}
                          </span>
                        </SelectValue>
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="never">{t('popup.form.exp_never')}</SelectItem>
                        <SelectItem value="1d">{t('popup.form.exp_1d')}</SelectItem>
                        <SelectItem value="7d">{t('popup.form.exp_7d')}</SelectItem>
                        <SelectItem value="30d">{t('popup.form.exp_30d')}</SelectItem>
                      </SelectContent>
                    </Select>
                  </Field>
                )}
              </form.Field>
            </div>

            <form.Field name="comment">
              {(field) => (
                <Field className="gap-1">
                  <FieldLabel htmlFor={`${formId}-comment`} className="text-xs">
                    {t('popup.form.comment')}
                  </FieldLabel>
                  <Input
                    id={`${formId}-comment`}
                    className="h-8 text-xs"
                    placeholder={t('popup.form.comment_placeholder')}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(e) => field.handleChange(e.target.value)}
                  />
                </Field>
              )}
            </form.Field>
          </div>
        </CollapsibleContent>
      </Collapsible>

      {submitError ? (
        <Alert variant="destructive">
          <AlertDescription className="text-xs">{submitError}</AlertDescription>
        </Alert>
      ) : null}

      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(isSubmitting) => (
          <Button
            type="submit"
            className="w-full transition-[transform,background-color] active:scale-[0.96]"
            disabled={isSubmitting}
          >
            {isSubmitting ? (
              <LoaderCircle className="size-4 animate-spin" aria-hidden="true" />
            ) : null}
            {isSubmitting ? t('popup.form.submitting') : t('popup.form.submit')}
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}
