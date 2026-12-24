import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { toast } from '#shared/utils/browser-toast'
import { apiFetch, getApiErrorMessage } from '@/lib/api'

interface LinkAiFormAdapter {
  getUrl: () => string
  getSlug: () => string
  setSlug: (slug: string) => void
  getOgMeta: () => { title: string; description: string }
  setTitle: (title: string) => void
  setDescription: (description: string) => void
}

export function useLinkAiAssist(adapter: LinkAiFormAdapter) {
  const { t } = useTranslation()
  const [aiSlugPending, setAiSlugPending] = useState(false)
  const [aiOgPending, setAiOgPending] = useState(false)

  const handleAiSlug = async () => {
    const url = adapter.getUrl()
    if (!url || aiSlugPending) return

    const original = adapter.getSlug()
    setAiSlugPending(true)
    try {
      const result = await apiFetch<{ slug: string }>('/api/link/ai', { query: { url } })
      if (adapter.getUrl() === url && adapter.getSlug() === original) {
        adapter.setSlug(result.slug)
      }
    } catch (error) {
      console.error(error)
      toast.error(t('links.ai_slug_failed'), { description: getApiErrorMessage(error) })
    } finally {
      setAiSlugPending(false)
    }
  }

  const handleAiOg = async () => {
    const url = adapter.getUrl()
    if (!url || aiOgPending) return

    const { title, description } = adapter.getOgMeta()
    setAiOgPending(true)
    try {
      const result = await apiFetch<{ title?: string; description?: string }>('/api/link/og-ai', {
        query: { url },
      })
      if (adapter.getUrl() !== url) return
      const current = adapter.getOgMeta()
      const nextTitle = current.title === title && result.title
      const nextDescription = current.description === description && result.description
      if (nextTitle) adapter.setTitle(nextTitle)
      if (nextDescription) adapter.setDescription(nextDescription)
      if (nextTitle || nextDescription) toast.success(t('links.ai_og_success'))
    } catch (error) {
      console.error(error)
      toast.error(t('links.ai_og_failed'), { description: getApiErrorMessage(error) })
    } finally {
      setAiOgPending(false)
    }
  }

  return { aiSlugPending, aiOgPending, handleAiSlug, handleAiOg }
}
