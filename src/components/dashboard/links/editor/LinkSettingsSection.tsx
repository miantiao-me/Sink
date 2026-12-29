import { useTranslation } from 'react-i18next'

import { AccordionItem } from '@/components/ui/accordion'
import { FieldGroup } from '@/components/ui/field'

import { FieldSwitch } from './FieldSwitch'
import {
  getGlobalOverrideBadge,
  type LinkEditorFormApi,
  LinkEditorSectionContent,
  SectionTrigger,
} from './LinkEditorShared'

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
  const { t } = useTranslation()
  return (
    <AccordionItem value="link_settings">
      <form.Subscribe
        selector={({ values }) =>
          [
            values.redirectWithQuery !== defaultRedirectWithQuery,
            values.cloaking,
            values.proxy,
            values.unsafe,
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
        </FieldGroup>
      </LinkEditorSectionContent>
    </AccordionItem>
  )
}
