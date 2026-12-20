import { useQuery } from '@tanstack/react-query'

import pkg from '../../package.json'

const currentVersion = pkg.version

function compareVersion(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < 3; i++) {
    if ((pa[i] || 0) > (pb[i] || 0)) return 1
    if ((pa[i] || 0) < (pb[i] || 0)) return -1
  }
  return 0
}

export function useVersionCheck() {
  const { data } = useQuery({
    queryKey: ['latest-sink-version'],
    queryFn: async () => {
      const response = await fetch(
        'https://cdn.jsdelivr.net/gh/miantiao-me/Sink@master/package.json',
      )
      if (!response.ok) throw new Error('Failed to check latest version')
      return (await response.json()) as { version?: string }
    },
    staleTime: 1000 * 60 * 60,
    retry: false,
  })

  const latestVersion = data?.version
  const hasUpdate = latestVersion !== undefined && compareVersion(latestVersion, currentVersion) > 0

  return { hasUpdate, currentVersion, latestVersion }
}
