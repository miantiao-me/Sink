import { useQuery } from '@tanstack/react-query'
import type { FeatureCollection, Geometry } from 'geojson'

import type { ChoroplethFeatureProperties } from '@/components/charts/choropleth'

export type WorldFeatureCollection = FeatureCollection<
  Geometry,
  ChoroplethFeatureProperties & { ISO_A2?: string }
>

export function useWorldGeoJson() {
  return useQuery({
    queryKey: ['world-countries-geojson'],
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: Number.POSITIVE_INFINITY,
    queryFn: async ({ signal }) => {
      const response = await fetch('/countries.geojson', { signal })
      if (!response.ok) throw new Error(`Failed to load countries.geojson (${response.status})`)
      return (await response.json()) as WorldFeatureCollection
    },
  })
}
