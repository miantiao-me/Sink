import { Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AccordionItem } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldGroup,
  FieldLabel,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

import { FieldSwitch } from './FieldSwitch'
import { ImageUploader } from './ImageUploader'
import {
  getGlobalOverrideBadge,
  type LinkEditorFormApi,
  LinkEditorSectionContent,
  SectionTrigger,
} from './LinkEditorShared'

export interface LinkOgSectionProps {
  form: LinkEditorFormApi
  formId: string
  currentSlug: string
  defaultDisableOg: boolean
  aiOgPending: boolean
  onAiOg: () => void
}

export function LinkOgSection({
  form,
  formId,
  currentSlug,
  defaultDisableOg,
  aiOgPending,
  onAiOg,
}: LinkOgSectionProps) {
  const { t } = useTranslation()

  return (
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
      <LinkEditorSectionContent>
        <FieldGroup className="gap-4">
          <form.Field name="disableOg">
            {(field) => {
              const badge = getGlobalOverrideBadge(field.state.value, defaultDisableOg, t)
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
                    onClick={onAiOg}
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
              <Field className="gap-2">
                <FieldContent>
                  <FieldLabel htmlFor={`${formId}-${field.name}`}>
                    {t('links.form.favicon')}
                  </FieldLabel>
                  <FieldDescription>{t('links.form.favicon_description')}</FieldDescription>
                </FieldContent>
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
      </LinkEditorSectionContent>
    </AccordionItem>
  )
}
