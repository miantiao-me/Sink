import { lazy, Suspense } from 'react'

import { useMediaQuery } from '@/hooks/use-media-query'
import { useThemeStore } from '@/stores/useThemeStore'

const AreaEffect = lazy(async () => ({
  default: (await import('@/components/charts/shader-reveal')).ChartShaderReveal,
}))
const MarkEffect = lazy(async () => ({
  default: (await import('@/components/charts/shader-reveal')).ShaderReveal,
}))

export function ChartEffect({ area = false }: { area?: boolean }) {
  const effect = useThemeStore((state) => state.chartEffect)
  const palette = useThemeStore((state) => state.chartPalette)
  const theme = useThemeStore((state) => state.resolved)
  const reducedMotion = useMediaQuery('(prefers-reduced-motion: reduce)')
  if (effect === 'off' || reducedMotion) return null

  const Reveal = area ? AreaEffect : MarkEffect
  return (
    <Suspense fallback={null}>
      <Reveal
        key={palette}
        effect={effect}
        palette="series"
        blend={theme === 'dark' ? 'plus-lighter' : 'normal'}
        intensity={0.65}
        linger={450}
      />
    </Suspense>
  )
}
