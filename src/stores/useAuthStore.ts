import { create } from 'zustand'

import type { AuthMethod, VerifyResponse } from '@/types'

interface AuthState {
  authMethod: AuthMethod | null
  userEmail: string | null
  accessEnabled: boolean
  isAdmin: boolean
  disableOg: boolean
  redirectWithQuery: boolean
  setAuthSession: (response: VerifyResponse) => void
  clearAuthSession: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  authMethod: null,
  userEmail: null,
  accessEnabled: false,
  isAdmin: false,
  disableOg: false,
  redirectWithQuery: false,

  setAuthSession(response) {
    set({
      authMethod: response.authMethod,
      userEmail: response.userEmail,
      accessEnabled: response.accessEnabled,
      isAdmin: response.isAdmin,
      disableOg: response.disableOg,
      redirectWithQuery: response.redirectWithQuery,
    })
  },

  clearAuthSession() {
    set({
      authMethod: null,
      userEmail: null,
      accessEnabled: false,
      isAdmin: false,
      disableOg: false,
      redirectWithQuery: false,
    })
  },
}))
