import { useQuery } from '@tanstack/react-query'

import { APP_CONFIG } from '#shared/config/app'

interface GithubStats {
  stars: number
  forks: number
}

const DEFAULT_STATS: GithubStats = {
  stars: 7000,
  forks: 4000,
}

export function useGithubStats(): { rawStats: GithubStats } {
  const repo = APP_CONFIG.github.replace('https://github.com/', '')
  const isBrowser = typeof window !== 'undefined'

  const { data } = useQuery({
    queryKey: ['github-stats', repo],
    enabled: isBrowser,
    staleTime: 1000 * 60 * 30,
    retry: false,
    queryFn: async () => {
      const response = await fetch(`https://api.github.com/repos/${repo}`)
      if (!response.ok) return DEFAULT_STATS
      const json = (await response.json()) as { stargazers_count?: number; forks_count?: number }
      return {
        stars: json.stargazers_count ?? DEFAULT_STATS.stars,
        forks: json.forks_count ?? DEFAULT_STATS.forks,
      }
    },
  })

  return {
    rawStats: data ?? DEFAULT_STATS,
  }
}
