import { Plus, Trash2 } from 'lucide-react'
import { useTranslation } from 'react-i18next'

import { AccordionItem } from '@/components/ui/accordion'
import { Button } from '@/components/ui/button'
import { Field, FieldError, FieldGroup, FieldLabel } from '@/components/ui/field'
import { Input } from '@/components/ui/input'

import { CountrySelect } from './CountrySelect'
import {
  createGeoRow,
  type LinkEditorFormApi,
  type LinkEditorGeoRow,
  LinkEditorSectionContent,
  SectionTrigger,
} from './LinkEditorShared'

export interface LinkGeoRoutingSectionProps {
  form: LinkEditorFormApi
  formId: string
  geoError: string
  onClearGeoError: () => void
}

function updateGeoRoute(
  routes: LinkEditorGeoRow[],
  id: string,
  patch: Partial<Pick<LinkEditorGeoRow, 'country' | 'url'>>,
): LinkEditorGeoRow[] {
  return routes.map((route) => (route.id === id ? { ...route, ...patch } : route))
}

export function LinkGeoRoutingSection({
  form,
  formId,
  geoError,
  onClearGeoError,
}: LinkGeoRoutingSectionProps) {
  const { t } = useTranslation()

  return (
    <AccordionItem value="geo">
      <form.Subscribe
        selector={({ values }) =>
          values.geo.filter((item) => item.country.trim() && item.url.trim()).length
        }
      >
        {(count) => <SectionTrigger label={t('links.form.geo_routing')} count={count} />}
      </form.Subscribe>
      <LinkEditorSectionContent>
        <FieldGroup className="gap-4">
          <form.Field name="geo">
            {(field) => (
              <div className="space-y-2">
                {field.state.value.map((item, index) => (
                  <div key={item.id} className="flex flex-col gap-2 sm:flex-row sm:items-start">
                    <Field className="w-full sm:w-56">
                      <FieldLabel htmlFor={`${formId}-geo-country-${index}`} className="sr-only">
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
                            updateGeoRoute(field.state.value, item.id, { country }),
                          )
                        }
                      />
                    </Field>
                    <Field className="flex-1">
                      <FieldLabel htmlFor={`${formId}-geo-url-${index}`} className="sr-only">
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
                            updateGeoRoute(field.state.value, item.id, { url: event.target.value }),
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
                          field.state.value.filter((route) => route.id !== item.id),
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
                    onClearGeoError()
                    field.handleChange([...field.state.value, createGeoRow()])
                  }}
                >
                  <Plus aria-hidden="true" className="mr-2 size-4" />
                  {t('links.form.add_geo_route')}
                </Button>
              </div>
            )}
          </form.Field>
        </FieldGroup>
      </LinkEditorSectionContent>
    </AccordionItem>
  )
}
