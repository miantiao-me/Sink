import { useCallback, useEffect, useState } from 'react'

import { hasOriginPermission, requestOriginPermission } from '~/lib/permissions'

export type OriginPermissionStatus = 'checking' | 'granted' | 'denied'

export function useOriginPermission(origin: string | null): {
  status: OriginPermissionStatus
  grant: () => Promise<boolean>
} {
  const [checked, setChecked] = useState<{ origin: string; granted: boolean } | null>(null)
  const [nonce, setNonce] = useState(0)

  useEffect(() => {
    if (!origin) return
    let active = true
    void hasOriginPermission(origin).then((granted) => {
      if (active) setChecked({ origin, granted })
    })
    return () => {
      active = false
    }
  }, [origin, nonce])

  const grant = useCallback(async (): Promise<boolean> => {
    if (!origin) return false
    const granted = await requestOriginPermission(origin)
    if (granted) {
      setChecked({ origin, granted: true })
      setNonce((n) => n + 1)
    }
    return granted
  }, [origin])

  if (!origin || checked?.origin !== origin) {
    return { status: 'checking', grant }
  }
  return { status: checked.granted ? 'granted' : 'denied', grant }
}
