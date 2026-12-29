import type { RelativeExpiration } from '#shared/utils/expiration'
import type { Link, LinkFormData, LinkListResponse, LinkSearchItem } from '@/types'

export type DashboardLinkStatus = 'active' | 'expired'

export type DashboardLink = Link & {
  tags?: string[]
  /** Present in admin link responses. */
  ownerEmail?: string | null
}

export type DashboardLinkFormData = Omit<LinkFormData, 'tags'> & {
  duration?: RelativeExpiration
  tags: string[]
}

export type DashboardLinkSearchItem = LinkSearchItem & {
  expiration?: number
  tags?: string[]
}

export type DashboardLinkListResponse = Omit<LinkListResponse, 'links'> & {
  links: DashboardLink[]
}
