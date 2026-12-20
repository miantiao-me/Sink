import { type FetchOptions, ofetch } from 'ofetch'

import { getAuthToken, removeAuthToken } from './auth-token'

export type ApiRequestOptions = Omit<FetchOptions<'json'>, 'headers'> & {
  headers?: Record<string, string>
  skipAuthRedirect?: boolean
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
  const { headers, skipAuthRedirect, ...fetchOptions } = options
  const token = getAuthToken()

  try {
    return await ofetch<T>(url, {
      ...fetchOptions,
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : { Authorization: 'Bearer ' }),
        'X-Requested-With': 'XMLHttpRequest',
        ...headers,
      },
    })
  } catch (error: unknown) {
    handleUnauthorized(error, Boolean(skipAuthRedirect))
    throw error
  }
}

export async function apiFetchText(
  url: string,
  options: Omit<FetchOptions<'text'>, 'headers' | 'responseType'> & {
    headers?: Record<string, string>
    skipAuthRedirect?: boolean
  } = {},
): Promise<string> {
  const { headers, skipAuthRedirect, ...fetchOptions } = options
  const token = getAuthToken()

  try {
    return await ofetch<string, 'text'>(url, {
      ...fetchOptions,
      responseType: 'text',
      headers: {
        ...(token ? { Authorization: `Bearer ${token}` } : { Authorization: 'Bearer ' }),
        'X-Requested-With': 'XMLHttpRequest',
        ...headers,
      },
    })
  } catch (error: unknown) {
    handleUnauthorized(error, Boolean(skipAuthRedirect))
    throw error
  }
}
