import { type RefObject, useCallback, useEffect, useMemo, useRef } from 'react'
import { useTranslation } from 'react-i18next'

import type { GlobeFeatureData } from '@/components/charts/globe'
import {
  GlobeChart,
  GlobeFeature,
  GlobeGraticule,
  GlobeMarker,
  GlobeSphere,
  GlobeTooltip,
  GlobeViewToggle,
  GlobeZoomControls,
  useGlobe,
} from '@/components/charts/globe'
import { Button } from '@/components/ui/button'
import { useAnalysisMetrics } from '@/hooks/use-analysis-queries'
import { useDocumentVisibility } from '@/hooks/use-document-visibility'
import { useWorldGeoJson } from '@/hooks/use-world-geojson'
import {
  formatCountryFeatureName,
  getScaledFeatureColor,
  resolveCountryCode,
} from '@/lib/geo-chart'
import { getRegionName } from '@/lib/intl'
import { formatNumber } from '@/lib/number'
import { cn } from '@/lib/utils'
import { useRealtimeStore } from '@/stores/useRealtimeStore'

// The chart handles modified wheels and pinches. Desktop has no page scroll to preserve.
function DesktopWheelZoom({ container }: { container: RefObject<HTMLDivElement | null> }) {
  const { zoomIn } = useGlobe()
  useEffect(() => {
    const node = container.current
    if (!node) return
    const onWheel = (event: WheelEvent) => {
      if (
        event.defaultPrevented ||
        event.deltaY >= 0 ||
        !window.matchMedia('(min-width: 1024px)').matches
      )
        return
      event.preventDefault()
      zoomIn(1.15)
    }
    node.addEventListener('wheel', onWheel, { passive: false })
    return () => node.removeEventListener('wheel', onWheel)
  }, [container, zoomIn])
  return null
}

export function RealtimeGlobe({ className }: { className?: string }) {
  const { t, i18n } = useTranslation()
  const timeRange = useRealtimeStore((state) => state.timeRange)
  const filters = useRealtimeStore((state) => state.filters)
  const isPaused = useRealtimeStore((state) => state.isPaused)
  const pulses = useRealtimeStore((state) => state.pulses)
  const visibility = useDocumentVisibility()

  const container = useRef<HTMLDivElement>(null)
  const geoQuery = useWorldGeoJson()
  const countriesQuery = useAnalysisMetrics('country', timeRange, filters, {
    queryKeyPrefix: 'realtime-metrics',
    enabled: !isPaused && timeRange.startAt > 0,
  })

  const { countByCode, maxCount } = useMemo(() => {
    const map = new Map<string, number>()
    let max = 0
    for (const item of countriesQuery.data ?? []) {
      const count = Number(item.count)
      map.set(item.name.toUpperCase(), count)
      if (count > max) max = count
    }
    return { countByCode: map, maxCount: max }
  }, [countriesQuery.data])

  const activePulses = useMemo(() => Object.values(pulses), [pulses])

  const getFeatureColor = useCallback(
    (feature: GlobeFeatureData) =>
      getScaledFeatureColor(countByCode.get(resolveCountryCode(feature)) ?? 0, maxCount),
    [countByCode, maxCount],
  )

  const getFeatureName = useCallback(
    (feature: GlobeFeatureData) => formatCountryFeatureName(feature, i18n.language),
    [i18n.language],
  )

  const getFeatureValue = useCallback(
    (feature: GlobeFeatureData) => {
      const value = countByCode.get(resolveCountryCode(feature))
      return value && value > 0 ? value : undefined
    },
    [countByCode],
  )

  const formatValue = useCallback(
    (value: number) => formatNumber(value, i18n.language),
    [i18n.language],
  )

  if (geoQuery.isError) {
    return (
      <div
        role="alert"
        className={cn(
          'flex size-full flex-col items-center justify-center gap-2 text-sm text-destructive',
          className,
        )}
      >
        <span>{t('dashboard.realtime.stats_error')}</span>
        <Button
          type="button"
          variant="link"
          size="sm"
          className="text-destructive"
          onClick={() => {
            void geoQuery.refetch()
          }}
        >
          {t('common.try_again')}
        </Button>
      </div>
    )
  }

  if (!geoQuery.data) {
    return (
      <output
        className={cn(
          'flex size-full items-center justify-center [container-type:size]',
          className,
        )}
      >
        <div className="size-[85cqmin] rounded-full bg-muted/20 motion-safe:animate-pulse" />
        <span className="sr-only">{t('dashboard.loading')}</span>
      </output>
    )
  }

  return (
    <div ref={container} className={cn('relative size-full', className)}>
      <GlobeChart
        data={geoQuery.data}
        autoRotate={isPaused || visibility !== 'visible' ? false : 6}
        draggable
        clickToZoom
        zoomEnabled
        zoomTransition={{ duration: 300 }}
        globeSize={0.85}
        aspectRatio="auto"
        className="size-full"
      >
        <DesktopWheelZoom container={container} />
        <GlobeSphere fill="var(--muted)" fillOpacity={0.35} stroke="var(--border)" />
        <GlobeGraticule stroke="var(--chart-grid)" />
        <GlobeFeature
          getFeatureColor={getFeatureColor}
          stroke="var(--background)"
          strokeWidth={0.5}
        />
        {activePulses.map((pulse) => (
          <GlobeMarker
            key={pulse.id}
            id={pulse.id}
            coordinates={pulse.coordinates}
            label={pulse.city || getRegionName(pulse.country, i18n.language)}
            value={pulse.count}
            size={7}
            color="var(--chart-1)"
            pulse="onChange"
            formatValue={formatValue}
          />
        ))}
        <GlobeTooltip
          getFeatureName={getFeatureName}
          getFeatureValue={getFeatureValue}
          formatValue={formatValue}
          valueLabel={t('dashboard.visits')}
          markerValueLabel={t('dashboard.visits')}
        />
        <GlobeViewToggle position="bottom-left" />
        <GlobeZoomControls position="bottom-right" className="lg:right-[19rem]" />
      </GlobeChart>
    </div>
  )
}
