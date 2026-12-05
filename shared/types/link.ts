import type { DateValue } from '@internationalized/date'
import type { AnyFieldApi } from '@tanstack/vue-form'
import type { Link } from '#shared/schemas/link'

export type { Link }

export type LinkUpdateType = 'create' | 'edit' | 'delete'

export interface LinkSearchItem {
  slug: string
  url: string
  domain?: string
  comment?: string
  tags?: string[]
}

export type RedirectWithQueryMode = 'default' | 'enabled' | 'disabled'
export type SocialPreviewMode = 'default' | 'allow' | 'disable'

// Form data derived from Link, with DateValue for expiration and required strings for optional fields
type LinkFormFields = Omit<Link, 'id' | 'createdAt' | 'updatedAt' | 'expiration' | 'geo' | 'tags' | 'redirectWithQuery' | 'disableOg'> & {
  expiration: DateValue | undefined
  geo: { country: string, url: string }[]
  redirectWithQuery: RedirectWithQueryMode
  disableOg: SocialPreviewMode
}

export type LinkFormData = {
  [K in keyof LinkFormFields]-?: [string] extends [NonNullable<LinkFormFields[K]>] ? string : LinkFormFields[K]
}

export type { AnyFieldApi }

export interface LinkListResponse {
  links: Link[]
  cursor: string
  list_complete: boolean
}

export type LinkSortBy = 'newest' | 'oldest' | 'az' | 'za'
export type LinkStatus = 'active' | 'expired' | 'all'

/** Sentinel owner filter value meaning "links with no owner", admin-only. */
export const UNASSIGNED_OWNER = '__unassigned__'

export interface LinkOwner {
  email: string | null
  count: number
}
