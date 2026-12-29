export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/i
export const RESERVED_SLUGS = ['dashboard'] as const
export const MAX_SLUG_LENGTH = 2048
export const DEFAULT_SLUG_LENGTH = 6
export const DEFAULT_MAX_URL_LENGTH = 16_384
export const DUPLICATE_CHECK_DELAY = 300
export const DUPLICATE_CHECK_LIMIT = 20

export function normalizeSlugLength(length: number | undefined) {
  return length !== undefined &&
    Number.isSafeInteger(length) &&
    length > 0 &&
    length <= MAX_SLUG_LENGTH
    ? length
    : DEFAULT_SLUG_LENGTH
}
