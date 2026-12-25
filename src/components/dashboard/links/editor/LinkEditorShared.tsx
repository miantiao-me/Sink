import { useForm } from '@tanstack/react-form'
import type { TFunction } from 'i18next'
import type { ReactNode } from 'react'

import { AccordionContent, AccordionTrigger } from '@/components/ui/accordion'
import { Badge } from '@/components/ui/badge'
import type { DashboardLinkFormData } from '@/types/dashboard-links'

export interface LinkEditorGeoRow {
  id: string
  country: string
  url: string
}

export type LinkEditorFormValues = Omit<DashboardLinkFormData, 'geo'> & {
  geo: LinkEditorGeoRow[]
}

export function createGeoRow(country = '', url = ''): LinkEditorGeoRow {
  return { id: crypto.randomUUID(), country, url }
}

export function useLinkEditorForm(
  defaultValues: LinkEditorFormValues,
  onSubmit: (value: LinkEditorFormValues) => Promise<void>,
) {
  return useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      await onSubmit(value)
    },
  })
}

export type LinkEditorFormApi = ReturnType<typeof useLinkEditorForm>

export function LinkEditorSectionContent({ children }: { children: ReactNode }) {
  return <AccordionContent className="px-1 pt-1">{children}</AccordionContent>
}

export function SectionTrigger({ label, count }: { label: string; count: number }) {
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

export function getGlobalOverrideBadge(value: boolean, globalDefault: boolean, t: TFunction) {
  const followsGlobal = value === globalDefault
  return {
    label: followsGlobal ? t('links.form.following_global') : t('links.form.overriding_global'),
    variant: (followsGlobal ? 'secondary' : 'outline') as 'secondary' | 'outline',
  }
}
