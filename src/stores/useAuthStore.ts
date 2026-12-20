import { create } from 'zustand'

import type { AuthMethod, VerifyResponse } from '@/types'

interface AuthState {
  authMethod: AuthMethod | null
  userID: string | null
  userEmail: string | null
  accessEnabled: boolean
  isAdmin: boolean
  disableOg: boolean
  redirectWithQuery: boolean
  verified: boolean
  setAuthSession: (response: VerifyResponse) => void
  clearAuthSession: () => void
}

export const useAuthStore = create<AuthState>((set) => ({
  authMethod: null,
  userID: null,
  userEmail: null,
  accessEnabled: false,
  isAdmin: false,
  disableOg: false,
  redirectWithQuery: false,
  verified: false,

  setAuthSession(response) {
    set({
      authMethod: response.authMethod,
      userID: response.userID,
      userEmail: response.userEmail,
      accessEnabled: response.accessEnabled,
      isAdmin: response.isAdmin,
      disableOg: response.disableOg,
      redirectWithQuery: response.redirectWithQuery,
      verified: true,
    })
  },

  clearAuthSession() {
    set({
      authMethod: null,
      userID: null,
      userEmail: null,
      accessEnabled: false,
      isAdmin: false,
      disableOg: false,
      redirectWithQuery: false,
      verified: false,
    })
  },
}))
