import { FetchError, type FetchOptions, ofetch } from 'ofetch'

import { runApiRequest } from '#shared/utils/api-requests'
import { toErrorMessage } from '#shared/utils/error'

import { getAuthToken, removeAuthToken } from './auth-token'
import { i18n } from './i18n'

export type ApiRequestOptions = Omit<FetchOptions<'json'>, 'headers'> & {
  headers?: Record<string, string>
  skipAuthRedirect?: boolean
}

export type ApiTextRequestOptions = Omit<FetchOptions<'text'>, 'headers' | 'responseType'> & {
  headers?: Record<string, string>
  skipAuthRedirect?: boolean
}

const apiClient = ofetch.create({
  retry: 0,
  onRequest({ request: target, options }) {
    if (typeof target === 'string' && /^\/api\/(?:stats|logs)\//.test(target))
      options.query = { trafficType: 'regular', ...options.query }

    const headers = new Headers(options.headers)
    headers.set('X-Requested-With', 'XMLHttpRequest')
    const token = getAuthToken()
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`)
    }
    options.headers = headers
  },
})

function request<T>(url: string, signal: AbortSignal | null | undefined, send: () => Promise<T>) {
  return typeof window === 'undefined'
    ? send()
    : runApiRequest(window.location.origin, url, signal, send)
}

function handleUnauthorized(error: unknown, skipAuthRedirect: boolean): void {
  const status =
    typeof error === 'object' && error !== null && 'status' in error
      ? (error as { status?: number }).status
      : undefined
  if (status !== 401 || skipAuthRedirect) return

  removeAuthToken()
  if (typeof window !== 'undefined' && window.location.pathname !== '/dashboard/login')
    window.location.assign('/dashboard/login')
}

export async function apiFetch<T = unknown>(
  url: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { skipAuthRedirect, ...fetchOptions } = options
  try {
    return await request(url, fetchOptions.signal, () => apiClient<T>(url, fetchOptions))
  } catch (error: unknown) {
    handleUnauthorized(error, Boolean(skipAuthRedirect))
    throw error
  }
}

export async function apiFetchText(
  url: string,
  options: ApiTextRequestOptions = {},
): Promise<string> {
  const { skipAuthRedirect, ...fetchOptions } = options
  try {
    return await request(url, fetchOptions.signal, () =>
      apiClient<string, 'text'>(url, {
        ...fetchOptions,
        responseType: 'text',
      }),
    )
  } catch (error: unknown) {
    handleUnauthorized(error, Boolean(skipAuthRedirect))
    throw error
  }
}

/** Extracts a concise server message from FetchError responses without raw HTTP method/URL noise. */
export function getApiErrorMessage(error: unknown): string {
  if (error instanceof Error && 'status' in error && error.status === 429)
    return i18n.t('dashboard.rate_limited')
  if (error instanceof FetchError) {
    const data = error.data as
      | { message?: unknown; statusText?: unknown; statusMessage?: unknown }
      | undefined
    for (const candidate of [data?.message, data?.statusText, data?.statusMessage]) {
      if (typeof candidate === 'string' && candidate.trim()) return candidate.trim()
    }
    if (error.statusMessage) return error.statusMessage
  }
  return toErrorMessage(error)
}
