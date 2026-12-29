import * as ImagePicker from 'expo-image-picker'

import type { SinkAPI } from '../api/client'
import { generateRandomSlug } from '../formatters'
import { t } from '../i18n'

const UPLOAD_MIME_ALLOWLIST = {
  image: new Set(['image/jpeg', 'image/png', 'image/webp', 'image/gif']),
  favicon: new Set([
    'image/png',
    'image/jpeg',
    'image/webp',
    'image/x-icon',
    'image/vnd.microsoft.icon',
  ]),
} as const

const UPLOAD_MAX_BYTES = {
  image: 5 * 1024 * 1024,
  favicon: 1024 * 1024,
} as const

export type UploadMediaResult =
  | { status: 'cancelled' }
  | { status: 'validationError'; message: string }
  | { status: 'uploaded'; url: string; generatedSlug?: string }

export async function pickAndUploadLinkMedia({
  api,
  kind,
  currentSlug,
  reservedSlugs,
  slugDefaultLength,
}: {
  api: SinkAPI
  kind: 'image' | 'favicon'
  currentSlug: string
  reservedSlugs?: string[]
  slugDefaultLength: number
}): Promise<UploadMediaResult> {
  const result = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: kind === 'favicon' ? [1, 1] : [16, 9],
    quality: kind === 'favicon' ? 0.75 : 0.85,
    // Ask iOS PhotoKit to transcode HEIC/HEIF into compatible JPEG automatically.
    preferredAssetRepresentationMode:
      ImagePicker.UIImagePickerPreferredAssetRepresentationMode.Compatible,
  })

  if (result.canceled || !result.assets?.[0]) {
    return { status: 'cancelled' }
  }

  const asset = result.assets[0]
  const mimeType = (asset.mimeType ?? 'image/jpeg').toLowerCase()

  if (!UPLOAD_MIME_ALLOWLIST[kind].has(mimeType)) {
    return {
      status: 'validationError',
      message:
        kind === 'favicon' ? t('editor.toast_favicon_format') : t('editor.toast_image_format'),
    }
  }

  const maxBytes = UPLOAD_MAX_BYTES[kind]
  if (asset.fileSize && asset.fileSize > maxBytes) {
    const limitMb = Math.round(maxBytes / (1024 * 1024))
    return {
      status: 'validationError',
      message: t('editor.toast_image_limit', { mb: limitMb }),
    }
  }

  // Server upload requires a non-empty slug; auto-fill one when creating.
  const trimmedSlug = currentSlug.trim()
  const generatedSlug = trimmedSlug
    ? undefined
    : generateRandomSlug(slugDefaultLength, reservedSlugs)
  const slugForUpload = trimmedSlug || generatedSlug
  if (!slugForUpload) return { status: 'validationError', message: t('validation.slug_invalid') }

  const ext =
    mimeType === 'image/x-icon' || mimeType === 'image/vnd.microsoft.icon'
      ? 'ico'
      : (mimeType.split('/')[1] ?? 'jpg')

  const uploaded = await api.uploadImage({
    uri: asset.uri,
    fileName: asset.fileName ?? `${kind}-${Date.now()}.${ext}`,
    mimeType,
    slug: slugForUpload,
    kind,
  })

  return { status: 'uploaded', url: uploaded.url, generatedSlug }
}
