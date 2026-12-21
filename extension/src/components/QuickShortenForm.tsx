import { ChevronDown, LoaderCircle, Shuffle, Sparkles } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'

import { APP_CONFIG, DEFAULT_SLUG_LENGTH } from '#shared/config/app'
import { type Link, nanoid } from '#shared/schemas/link'
import { MAX_SLUG_LENGTH } from '#shared/utils/link-search'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/utils'
import { ExtensionInput } from '~/components/ExtensionInput'
import { useLinkForm } from '~/hooks/useLinkForm'
import { createLink, formatSinkError, generateAiSlug, SinkApiError } from '~/lib/client'
import { copyTextToClipboard } from '~/lib/clipboard'
import type { Translator } from '~/lib/i18n'
import { linkFields, validateUrl } from '~/lib/link-form'
import { broadcastLinkMutated } from '~/lib/messages'
import type { InstanceProfile } from '~/lib/storage'
import { buildShortUrl } from '~/lib/url'

import { LinkUrlField, LinkOptionsFields } from './LinkFormFields'

const RESERVED_SLUGS = new Set<string>(APP_CONFIG.reserveSlug.map((slug) => slug.toLowerCase()))

type AiSlugState = 'idle' | 'loading' | 'unavailable'

export interface QuickShortenFormProps {
  instance: InstanceProfile
  initialUrl: string
  initialTitle?: string
  autoCopy: boolean
  t: Translator
  onCreated: (result: { link: Link; shortUrl: string; copied: boolean }) => void
}

export function QuickShortenForm({
  instance,
  initialUrl,
  initialTitle,
  autoCopy,
  t,
  onCreated,
}: QuickShortenFormProps) {
  const formId = useId()
  const [optionsOpen, setOptionsOpen] = useState(false)
  const [aiState, setAiState] = useState<AiSlugState>('idle')
  const slugLength = instance.cachedConfig?.slugDefaultLength ?? DEFAULT_SLUG_LENGTH

  function validateSlug(raw: string): string | undefined {
    const trimmed = raw.trim()
    if (!trimmed) return undefined
    if (trimmed.length > MAX_SLUG_LENGTH) {
      return t('popup.validation.slug_too_long', { max: MAX_SLUG_LENGTH })
    }
    if (!APP_CONFIG.slugRegex.test(trimmed)) return t('popup.validation.slug_invalid')
    if (RESERVED_SLUGS.has(trimmed.toLowerCase())) return t('popup.validation.slug_reserved')
    return undefined
  }

  const { form, submitError } = useLinkForm(
    {
      url: initialUrl,
      slug: '',
      domain: instance.defaultDomain ?? '',
      tags: '',
      comment: '',
      password: '',
      expiration: 'never',
    },
    t,
    async (value) => {
      const fields = linkFields(value)
      const response = await createLink(instance, {
        ...fields,
        slug: value.slug.trim() || undefined,
        tags: fields.tags.length ? fields.tags : undefined,
      })

      const shortUrl =
        response.shortLink ||
        buildShortUrl(instance.origin, response.link.slug, response.link.domain)
      const copied = autoCopy ? await copyTextToClipboard(shortUrl) : false
      broadcastLinkMutated(instance.origin)
      onCreated({ link: response.link, shortUrl, copied })
    },
  )

  async function handleGenerateAiSlug(): Promise<void> {
    const currentUrl = form.getFieldValue('url').trim()
    const urlError = validateUrl(currentUrl, t, instance.cachedConfig?.maxUrlLength)
    if (urlError) {
      toast.error(urlError)
      return
    }

    const initialSlug = form.getFieldValue('slug')
    setAiState('loading')
    try {
      const result = await generateAiSlug(instance, currentUrl)
      if (
        result.slug &&
        form.getFieldValue('url').trim() === currentUrl &&
        form.getFieldValue('slug') === initialSlug
      )
        form.setFieldValue('slug', result.slug)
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
        <LinkUrlField form={form} t={t} instance={instance} />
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
                  <ExtensionInput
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
            <LinkOptionsFields form={form} instance={instance} t={t} initialTitle={initialTitle} />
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
