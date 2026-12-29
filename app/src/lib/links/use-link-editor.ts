import * as Haptics from 'expo-haptics'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { DEFAULT_SLUG_LENGTH, DUPLICATE_CHECK_DELAY } from '../../../../shared/config/link-defaults'
import { duplicateTarget } from '../../../../shared/utils/domain'
import {
  appendTagsFromInput,
  buildLinkPayload,
  createInitialEditorFields,
  isEditorDirty,
  isReservedSlug,
  isValidSlugFormat,
  validateEditorFields,
  type EditorValidationError,
  type LinkEditorFields,
} from '../api/payload'
import { APIError, getUserErrorMessage, isAbortError, type SinkLink } from '../api/types'
import { copyAppText } from '../clipboard'
import { buildShortURL, generateRandomSlug, isValidDestinationURL } from '../formatters'
import { getAppLocale, t } from '../i18n'
import { useSession } from '../session/provider'
import { useLinksStore } from './provider'
import { pickAndUploadLinkMedia } from './upload-media'

export type EditorFieldError = EditorValidationError

export type EditorBusyTask = 'idle' | 'saving' | 'aiSlug' | 'aiOg' | 'uploadImage' | 'uploadFavicon'

/** Explicit 4-state editor state machine eliminating loading/error/editing contradictions. */
export type EditorPhase =
  | { status: 'loading' }
  | { status: 'loadError' }
  | {
      status: 'editing'
      busy: EditorBusyTask
      error: EditorFieldError | null
    }
  | {
      status: 'created'
      link: SinkLink
    }

export function useLinkEditor({
  id,
  slug,
  prefillUrl,
  onEdited,
  onToast,
}: {
  id?: string
  slug?: string
  prefillUrl?: string
  onEdited: () => void
  onToast: (message: string, tone?: 'default' | 'error') => void
}) {
  const { api, serverURL, disableOg, redirectWithQuery, instanceConfig, handleAuthFailure } =
    useSession()
  const { findLinkById, findLinkBySlug, fetchLinkBySlug, upsertLocal } = useLinksStore()

  const globalDefaults = useMemo(
    () => ({ disableOg, redirectWithQuery }),
    [disableOg, redirectWithQuery],
  )

  const cachedExisting = useMemo(
    () => (id ? findLinkById(id) : undefined) ?? (slug ? findLinkBySlug(slug) : undefined),
    [findLinkById, findLinkBySlug, id, slug],
  )

  const [fetchedExisting, setFetchedExisting] = useState<SinkLink | null>(null)
  const hydratedSlugRef = useRef<string | null>(null)
  const mountedRef = useRef(true)

  useEffect(() => {
    mountedRef.current = true
    return () => {
      mountedRef.current = false
    }
  }, [])

  const existing = cachedExisting ?? fetchedExisting ?? undefined
  const isEditing = Boolean(existing || slug)

  const [baselineFields, setBaselineFields] = useState<LinkEditorFields>(() =>
    createInitialEditorFields(existing, prefillUrl, globalDefaults),
  )
  const [fields, setFields] = useState<LinkEditorFields>(baselineFields)
  const latestFields = useRef(fields)
  latestFields.current = fields
  const [tagDraft, setTagDraft] = useState('')
  const [duplicateLink, setDuplicateLink] = useState<SinkLink | null>(null)
  const [phase, setPhase] = useState<EditorPhase>(() =>
    !cachedExisting && Boolean(slug)
      ? { status: 'loading' }
      : { status: 'editing', busy: 'idle', error: null },
  )

  // When editing a link found via server search (outside paginated cache),
  // fetch its full record once by slug so all fields populate accurately.
  useEffect(() => {
    if (cachedExisting || !slug) {
      setPhase((prev) =>
        prev.status === 'loading' || prev.status === 'loadError'
          ? { status: 'editing', busy: 'idle', error: null }
          : prev,
      )
      return
    }
    if (hydratedSlugRef.current === slug) return
    const controller = new AbortController()
    setPhase({ status: 'loading' })
    void fetchLinkBySlug(slug, controller.signal).then((found) => {
      if (controller.signal.aborted || !mountedRef.current) return
      hydratedSlugRef.current = slug
      if (found) {
        const nextInitial = createInitialEditorFields(found, undefined, globalDefaults)
        setFetchedExisting(found)
        setBaselineFields(nextInitial)
        setFields(nextInitial)
        setPhase({ status: 'editing', busy: 'idle', error: null })
      } else {
        setPhase({ status: 'loadError' })
      }
    })
    return () => controller.abort()
  }, [cachedExisting, fetchLinkBySlug, globalDefaults, slug])

  // Debounced duplicate destination URL check via POST /api/link/search (Sink & Slite parity).
  const targetUrl = duplicateTarget(fields.url)
  useEffect(() => {
    if (!api || phase.status !== 'editing') {
      setDuplicateLink(null)
      return
    }
    setDuplicateLink(null)
    if (!targetUrl) return
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const matches = await api.searchByExactUrl(targetUrl, controller.signal)
        if (controller.signal.aborted || !mountedRef.current) return
        const ownSlug = existing?.slug?.toLowerCase()
        const found = matches.find((item) => item.slug.toLowerCase() !== ownSlug) ?? null
        setDuplicateLink(found)
      } catch (err) {
        if (!isAbortError(err) && mountedRef.current) {
          setDuplicateLink(null)
        }
      }
    }, DUPLICATE_CHECK_DELAY)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [api, targetUrl, existing?.slug, phase.status])

  const dirty = useMemo(
    () => isEditorDirty(fields, baselineFields, isEditing, tagDraft),
    [baselineFields, fields, isEditing, tagDraft],
  )

  const clearErrorKind = useCallback((kind?: EditorFieldError['kind']) => {
    setPhase((prev) => {
      if (prev.status !== 'editing' || !prev.error) return prev
      if (kind && prev.error.kind !== kind) return prev
      return { ...prev, error: null }
    })
  }, [])

  const patchFields = useCallback((patch: Partial<LinkEditorFields>) => {
    setFields((prev) => ({ ...prev, ...patch }))
  }, [])

  const resetForNew = useCallback(() => {
    const fresh = createInitialEditorFields(null, '', globalDefaults)
    setBaselineFields(fresh)
    setFields(fresh)
    setTagDraft('')
    setDuplicateLink(null)
    setPhase({ status: 'editing', busy: 'idle', error: null })
  }, [globalDefaults])

  const addTagsBatch = useCallback(
    (rawInput?: string) => {
      const result = appendTagsFromInput(fields.tags, rawInput ?? tagDraft)
      if (result.tags.length !== fields.tags.length) {
        patchFields({ tags: result.tags })
      }
      if (!result.ok) {
        setPhase((prev) =>
          prev.status === 'editing'
            ? { ...prev, error: { kind: 'tag', message: result.error } }
            : prev,
        )
      } else {
        clearErrorKind('tag')
        setTagDraft('')
      }
    },
    [clearErrorKind, fields.tags, patchFields, tagDraft],
  )

  const removeTag = useCallback(
    (tag: string) => {
      clearErrorKind('tag')
      patchFields({ tags: fields.tags.filter((item) => item !== tag) })
    },
    [clearErrorKind, fields.tags, patchFields],
  )

  const randomizeSlug = useCallback(() => {
    Haptics.selectionAsync().catch(() => {})
    clearErrorKind('slug')
    const len = instanceConfig?.slugDefaultLength ?? DEFAULT_SLUG_LENGTH
    patchFields({ slug: generateRandomSlug(len, instanceConfig?.reservedSlugs) })
  }, [clearErrorKind, instanceConfig, patchFields])

  const suggestAiSlug = useCallback(async () => {
    if (!api || phase.status !== 'editing' || phase.busy !== 'idle') return
    const target = fields.url.trim()
    if (!target || !isValidDestinationURL(target)) {
      onToast(t('editor.toast_enter_url_ai'), 'error')
      return
    }
    setPhase({ status: 'editing', busy: 'aiSlug', error: null })
    try {
      const suggestion = await api.aiSlug(target)
      if (!mountedRef.current) return
      if (latestFields.current.url.trim() !== target || latestFields.current.slug !== fields.slug)
        return
      patchFields({ slug: suggestion })
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
    } catch (err) {
      if (!mountedRef.current) return
      if (err instanceof APIError && err.code === 'unauthorized') {
        handleAuthFailure()
      } else if (err instanceof APIError && err.statusCode === 501) {
        onToast(t('editor.toast_ai_disabled'))
      } else {
        onToast(t('editor.toast_ai_slug_unavailable'))
      }
    } finally {
      if (mountedRef.current) {
        setPhase((prev) => (prev.status === 'editing' ? { ...prev, busy: 'idle' } : prev))
      }
    }
  }, [api, fields.url, fields.slug, handleAuthFailure, onToast, patchFields, phase])

  const suggestAiOg = useCallback(async () => {
    if (!api || phase.status !== 'editing' || phase.busy !== 'idle') return
    const target = fields.url.trim()
    if (!target || !isValidDestinationURL(target)) {
      onToast(t('editor.toast_enter_url_og'), 'error')
      return
    }
    setPhase({ status: 'editing', busy: 'aiOg', error: null })
    try {
      const og = await api.ogAi(target, getAppLocale())
      if (!mountedRef.current) return
      const current = latestFields.current
      if (current.url.trim() !== target) return
      if (!og.title && !og.description) {
        onToast(t('editor.toast_ai_og_empty'), 'error')
        return
      }
      const patch: Partial<LinkEditorFields> = {}
      if (og.title && current.title === fields.title) patch.title = og.title
      if (og.description && current.description === fields.description)
        patch.description = og.description
      if (patch.title || patch.description) {
        patchFields(patch)
        onToast(t('editor.toast_ai_og_generated'))
      }
    } catch (err) {
      if (!mountedRef.current) return
      if (err instanceof APIError && err.code === 'unauthorized') {
        handleAuthFailure()
      } else if (err instanceof APIError && err.statusCode === 501) {
        onToast(t('editor.toast_ai_disabled'))
      } else {
        onToast(t('editor.toast_ai_og_unavailable'), 'error')
      }
    } finally {
      if (mountedRef.current) {
        setPhase((prev) => (prev.status === 'editing' ? { ...prev, busy: 'idle' } : prev))
      }
    }
  }, [
    api,
    fields.url,
    fields.title,
    fields.description,
    handleAuthFailure,
    onToast,
    patchFields,
    phase,
  ])

  const uploadMedia = useCallback(
    async (kind: 'image' | 'favicon') => {
      if (!api || phase.status !== 'editing' || phase.busy !== 'idle') return

      const trimmedSlug = fields.slug.trim()
      if (
        trimmedSlug &&
        (!isValidSlugFormat(trimmedSlug) ||
          isReservedSlug(trimmedSlug, instanceConfig?.reservedSlugs))
      ) {
        setPhase({
          status: 'editing',
          busy: 'idle',
          error: { kind: 'slug', message: t('editor.err_slug_before_upload') },
        })
        return
      }

      const busyTask: EditorBusyTask = kind === 'favicon' ? 'uploadFavicon' : 'uploadImage'
      setPhase({ status: 'editing', busy: busyTask, error: null })

      try {
        const result = await pickAndUploadLinkMedia({
          api,
          kind,
          currentSlug: trimmedSlug,
          reservedSlugs: instanceConfig?.reservedSlugs,
          slugDefaultLength: instanceConfig?.slugDefaultLength ?? DEFAULT_SLUG_LENGTH,
        })
        if (!mountedRef.current || result.status === 'cancelled') return

        if (result.status === 'validationError') {
          onToast(result.message, 'error')
          return
        }

        patchFields({
          ...(result.generatedSlug ? { slug: result.generatedSlug } : {}),
          ...(kind === 'favicon' ? { favicon: result.url } : { image: result.url }),
        })
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
        onToast(
          kind === 'favicon'
            ? t('editor.toast_favicon_uploaded')
            : t('editor.toast_image_uploaded'),
        )
      } catch (err) {
        if (!mountedRef.current) return
        if (err instanceof APIError && err.code === 'unauthorized') {
          handleAuthFailure()
        } else {
          onToast(getUserErrorMessage(err, t('editor.toast_upload_storage')), 'error')
        }
      } finally {
        if (mountedRef.current) {
          setPhase((prev) => (prev.status === 'editing' ? { ...prev, busy: 'idle' } : prev))
        }
      }
    },
    [api, fields.slug, handleAuthFailure, instanceConfig, onToast, patchFields, phase],
  )

  const save = useCallback(async () => {
    if (!api || phase.status !== 'editing' || phase.busy !== 'idle') return
    if (isEditing && !existing) {
      setPhase({
        status: 'editing',
        busy: 'idle',
        error: { kind: 'form', message: t('editor.err_load_missing') },
      })
      return
    }

    let workingFields = fields
    if (tagDraft.trim()) {
      const merged = appendTagsFromInput(fields.tags, tagDraft)
      if (!merged.ok) {
        setPhase({
          status: 'editing',
          busy: 'idle',
          error: { kind: 'tag', message: merged.error },
        })
        return
      }
      workingFields = { ...fields, tags: merged.tags }
      setFields(workingFields)
      setTagDraft('')
    }

    const validationError = validateEditorFields(workingFields, {
      existing,
      reservedSlugs: instanceConfig?.reservedSlugs,
      maxUrlLength: instanceConfig?.maxUrlLength,
    })
    if (validationError) {
      setPhase({ status: 'editing', busy: 'idle', error: validationError })
      return
    }

    setPhase({ status: 'editing', busy: 'saving', error: null })
    try {
      const payload = buildLinkPayload(workingFields, existing, globalDefaults)
      const saved = isEditing ? await api.editLink(payload) : await api.createLink(payload)

      if (!mountedRef.current) return
      upsertLocal(saved, { insertIntoList: true })

      if (isEditing) {
        onToast(t('editor.toast_updated'))
        onEdited()
        return
      }

      await copyAppText(buildShortURL(serverURL, saved.slug, saved.domain))
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {})
      setPhase({ status: 'created', link: saved })
    } catch (err) {
      if (!mountedRef.current) return
      if (err instanceof APIError) {
        if (err.code === 'slugTaken') {
          setPhase({
            status: 'editing',
            busy: 'idle',
            error: { kind: 'slug', message: t('editor.err_slug_taken') },
          })
          return
        }
        if (err.code === 'unauthorized') {
          setPhase({ status: 'editing', busy: 'idle', error: null })
          handleAuthFailure()
          return
        }
      }
      setPhase({
        status: 'editing',
        busy: 'idle',
        error: {
          kind: 'form',
          message: getUserErrorMessage(err, t('editor.err_save_failed')),
        },
      })
    }
  }, [
    api,
    existing,
    fields,
    globalDefaults,
    handleAuthFailure,
    instanceConfig?.reservedSlugs,
    instanceConfig?.maxUrlLength,
    isEditing,
    onEdited,
    onToast,
    phase,
    serverURL,
    tagDraft,
    upsertLocal,
  ])

  return {
    isEditing,
    existing,
    fields,
    tagDraft,
    setTagDraft,
    duplicateLink,
    phase,
    dirty,
    patchFields,
    clearErrorKind,
    addTag: addTagsBatch,
    removeTag,
    randomizeSlug,
    suggestAiSlug,
    suggestAiOg,
    uploadMedia,
    resetForNew,
    save,
  }
}
