import { useForm } from '@tanstack/react-form'
import { useState } from 'react'

import { formatSinkError } from '~/lib/client'
import type { Translator } from '~/lib/i18n'
import type { LinkFormValues } from '~/lib/link-form'

export function useLinkForm(
  defaultValues: LinkFormValues,
  t: Translator,
  save: (value: LinkFormValues) => Promise<void>,
) {
  const [submitError, setSubmitError] = useState<string | null>(null)
  const form = useForm({
    defaultValues,
    onSubmit: async ({ value }) => {
      setSubmitError(null)
      try {
        await save(value)
      } catch (error) {
        setSubmitError(formatSinkError(error, t))
      }
    },
  })
  return { form, submitError }
}
