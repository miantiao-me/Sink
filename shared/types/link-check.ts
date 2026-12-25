import type {
  LinkCheckConfig,
  LinkCheckConfigInput,
  LinkCheckRequest,
} from '#shared/schemas/link-check'

export type { LinkCheckConfig, LinkCheckConfigInput, LinkCheckRequest }

export interface LinkCheckTarget {
  slug: string
  url: string
}

export interface LinkCheckResult extends LinkCheckTarget {
  status: number
  ok: boolean
  skipped?: true
  error?: string
  duration: number
  checkedAt: string
}

export interface LinkCheckResponse {
  results: LinkCheckResult[]
  cursor?: string
  list_complete: boolean
}
