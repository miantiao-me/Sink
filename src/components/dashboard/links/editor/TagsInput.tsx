import { X } from 'lucide-react'
import type { CompositionEvent, KeyboardEvent } from 'react'
import { useId, useImperativeHandle, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Badge } from '@/components/ui/badge'
import { Field, FieldDescription, FieldLabel } from '@/components/ui/field'

export interface TagsInputHandle {
  commit: () => boolean
}

export interface TagsInputProps {
  ref?: React.Ref<TagsInputHandle>
  value: string[]
  onChange: (tags: string[]) => void
}

export function TagsInput({ ref, value, onChange }: TagsInputProps) {
  const { t } = useTranslation()
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const [announcement, setAnnouncement] = useState('')
  const isComposingRef = useRef(false)
  const lastCompositionEndAtRef = useRef<number | null>(null)
  const inputId = useId()
  const descriptionId = useId()
  const errorId = useId()

  const commit = (): boolean => {
    if (isComposingRef.current) return false

    const tag = input.trim().toLowerCase()
    setError('')

    if (!tag) return true

    if (tag.length > 32) {
      setError(t('links.form.tag_too_long'))
      return false
    }

    if (value.includes(tag)) {
      setInput('')
      return true
    }

    if (value.length >= 10) {
      setError(t('links.form.tags_limit'))
      return false
    }

    onChange([...value, tag])
    setInput('')
    setAnnouncement(t('links.form.tag_added', { tag }))
    return true
  }

  useImperativeHandle(ref, () => ({ commit }))

  const removeTag = (index: number) => {
    const removed = value[index]
    onChange(value.filter((_, tagIndex) => tagIndex !== index))
    setError('')
    if (removed) setAnnouncement(t('links.form.tag_removed', { tag: removed }))
  }

  const handleCompositionStart = () => {
    isComposingRef.current = true
  }

  const handleCompositionEnd = (event: CompositionEvent<HTMLInputElement>) => {
    isComposingRef.current = false
    // Safari can deliver compositionend before the confirming Enter keydown (WebKit bug 165004).
    lastCompositionEndAtRef.current = event.timeStamp
  }

  const isImeConfirming = (event: KeyboardEvent<HTMLInputElement>): boolean => {
    return (
      event.nativeEvent.isComposing ||
      isComposingRef.current ||
      (lastCompositionEndAtRef.current !== null &&
        Math.abs(event.timeStamp - lastCompositionEndAtRef.current) < 50)
    )
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault()
      if (isImeConfirming(event)) return
      commit()
      return
    }

    if (isImeConfirming(event)) return

    if (event.key === ',') {
      event.preventDefault()
      commit()
    } else if (event.key === 'Backspace' && !input && value.length > 0) {
      removeTag(value.length - 1)
    }
  }

  return (
    <Field>
      <FieldLabel htmlFor={inputId}>{t('links.form.tags')}</FieldLabel>
      <FieldDescription id={descriptionId}>{t('links.form.tags_description')}</FieldDescription>
      <div
        className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-md border border-input bg-transparent px-2 py-1 text-sm shadow-xs transition-colors outline-none focus-within:border-ring focus-within:ring-3 focus-within:ring-ring/50 dark:bg-input/30"
        aria-invalid={error ? 'true' : undefined}
      >
        {value.map((tag, index) => (
          <Badge key={tag} variant="secondary" className="h-7 max-w-full gap-1 py-0 pr-1 sm:h-5">
            <span className="truncate">{tag}</span>
            <button
              type="button"
              className="inline-flex size-5 items-center justify-center rounded-full hover:bg-muted-foreground/20 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
              aria-label={t('links.form.tag_remove', { tag })}
              onClick={() => removeTag(index)}
            >
              <X className="size-3" aria-hidden="true" />
            </button>
          </Badge>
        ))}
        <input
          id={inputId}
          type="text"
          name="tags"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          autoComplete="off"
          autoCapitalize="none"
          spellCheck={false}
          className="h-7 min-w-28 flex-1 bg-transparent px-1 text-base outline-none placeholder:text-muted-foreground md:text-sm"
          placeholder={t('links.form.tags_placeholder')}
          aria-describedby={error ? `${descriptionId} ${errorId}` : descriptionId}
          aria-invalid={error ? 'true' : undefined}
          onBlur={() => {
            if (!isComposingRef.current) commit()
          }}
          onCompositionStart={handleCompositionStart}
          onCompositionEnd={handleCompositionEnd}
          onKeyDown={handleKeyDown}
        />
      </div>
      {error ? (
        <p id={errorId} className="text-sm text-destructive" role="alert" aria-live="polite">
          {error}
        </p>
      ) : null}
      <output className="sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </output>
    </Field>
  )
}
