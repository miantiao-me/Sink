import { ImagePlus, LoaderCircle, X } from 'lucide-react'
import type { ChangeEvent, DragEvent } from 'react'
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { toast } from '#shared/utils/browser-toast'
import type { ImageUploadKind } from '#shared/utils/image'
import { IMAGE_UPLOAD_KINDS, isIconType } from '#shared/utils/image'
import { Button } from '@/components/ui/button'
import { apiFetch, getApiErrorMessage } from '@/lib/api'
import { resizeFavicon } from '@/lib/favicon'
import { cn } from '@/lib/utils'

export interface ImageUploaderProps {
  value?: string
  onChange: (url: string) => void
  slug: string
  inputId: string
  kind?: ImageUploadKind
}

export function ImageUploader({
  value,
  onChange,
  slug,
  inputId,
  kind = 'image',
}: ImageUploaderProps) {
  const { t } = useTranslation()
  const [uploading, setUploading] = useState(false)
  const [dragOver, setDragOver] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const canUpload = Boolean(slug.trim())
  const isFavicon = kind === 'favicon'
  const allowedTypes = IMAGE_UPLOAD_KINDS[kind].types
  const formats = [
    ...new Set(
      allowedTypes.map((type) => (isIconType(type) ? 'ICO' : type.split('/')[1]!.toUpperCase())),
    ),
  ].join(', ')

  const handleFile = async (file: File) => {
    if (uploading) return

    if (!canUpload) {
      toast.error(t('links.form.slug_required'))
      return
    }

    if (file.type === 'image/svg+xml') {
      toast.error(t('links.form.image_svg_unsupported', { formats }))
      return
    }

    if (!allowedTypes.includes(file.type)) {
      toast.error(
        isFavicon
          ? t('links.form.favicon_invalid_type', { formats })
          : t('links.form.image_invalid_type'),
      )
      return
    }

    const { maxSize } = IMAGE_UPLOAD_KINDS[kind]
    if (file.size > maxSize) {
      toast.error(t(isFavicon ? 'links.form.favicon_size_limit' : 'links.form.image_size_limit'))
      return
    }

    setUploading(true)
    try {
      const uploadFile = isFavicon ? await resizeFavicon(file) : file
      if (uploadFile.size > maxSize) {
        toast.error(t('links.form.favicon_size_limit'))
        return
      }

      const formData = new FormData()
      formData.append('file', uploadFile)
      formData.append('slug', slug)
      formData.append('kind', kind)

      const result = await apiFetch<{ url: string }>('/api/upload/image', {
        method: 'POST',
        body: formData,
      })

      onChange(result.url)
      toast.success(t('links.form.image_upload_success'))
    } catch (error) {
      console.error(error)
      toast.error(t('links.form.image_upload_failed'), {
        description: getApiErrorMessage(error),
      })
    } finally {
      setUploading(false)
    }
  }

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) void handleFile(file)
    event.target.value = ''
  }

  const handleDrop = (event: DragEvent<HTMLButtonElement>) => {
    event.preventDefault()
    setDragOver(false)
    const file = event.dataTransfer.files[0]
    if (file) void handleFile(file)
  }

  return (
    <div className={cn('space-y-2', isFavicon && 'max-w-40')}>
      <input
        id={inputId}
        ref={fileInputRef}
        type="file"
        name="image"
        accept={allowedTypes.join(',')}
        className="hidden"
        disabled={!canUpload || uploading}
        onChange={handleFileChange}
      />

      {!value ? (
        <button
          type="button"
          disabled={!canUpload || uploading}
          aria-busy={uploading}
          aria-label={canUpload ? t('links.form.image_upload_hint') : t('links.form.slug_required')}
          style={{ aspectRatio: isFavicon ? '1 / 1' : '1200 / 630' }}
          className={cn(
            'relative flex w-full items-center justify-center rounded-md border-2 border-dashed transition-colors outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50',
            !canUpload ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
            dragOver
              ? 'border-primary bg-primary/5'
              : 'border-muted-foreground/25 hover:border-primary/50',
          )}
          onClick={() => {
            if (canUpload && !uploading) fileInputRef.current?.click()
          }}
          onDrop={handleDrop}
          onDragOver={(event) => {
            event.preventDefault()
            setDragOver(true)
          }}
          onDragLeave={() => setDragOver(false)}
        >
          <div className="flex flex-col items-center gap-1 px-2 text-center text-muted-foreground">
            {uploading ? (
              <LoaderCircle className="size-8 motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <ImagePlus aria-hidden="true" className="size-8" />
            )}
            <span className="text-sm">
              {canUpload ? t('links.form.image_upload_hint') : t('links.form.slug_required')}
            </span>
            {canUpload ? (
              <span className="text-xs opacity-60">
                {t(isFavicon ? 'links.form.favicon_ratio_hint' : 'links.form.image_ratio_hint')}
              </span>
            ) : null}
          </div>
        </button>
      ) : (
        <div
          className="relative w-full overflow-hidden rounded-md"
          style={{ aspectRatio: isFavicon ? '1 / 1' : '1200 / 630' }}
        >
          <img
            src={value}
            alt={t(isFavicon ? 'links.form.favicon_preview' : 'links.form.image_preview')}
            className={cn('size-full rounded-md', isFavicon ? 'object-contain' : 'object-cover')}
          />
          <Button
            type="button"
            variant="destructive"
            size="icon"
            className="absolute top-2 right-2"
            aria-label={`${t('common.delete')}: ${t(isFavicon ? 'links.form.favicon_preview' : 'links.form.image_preview')}`}
            onClick={() => onChange('')}
          >
            <X aria-hidden="true" className="size-4" />
          </Button>
        </div>
      )}
    </div>
  )
}
