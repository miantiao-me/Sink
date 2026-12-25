export interface LogEvent {
  id: string
  slug: string
  domain?: string
  os?: string
  browser?: string
  country?: string
  city?: string
  latitude?: number
  longitude?: number
  COLO?: string
  timestamp: number
}
