import { useSyncExternalStore } from 'react'

export function useDocumentVisibility(): DocumentVisibilityState {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof document === 'undefined') return () => {}
      document.addEventListener('visibilitychange', onStoreChange)
      return () => document.removeEventListener('visibilitychange', onStoreChange)
    },
    () => (typeof document !== 'undefined' ? document.visibilityState : 'visible'),
    () => 'visible',
  )
}
