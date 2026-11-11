import * as maplibregl from 'maplibre-gl'
import type { FeatureCollection } from 'geojson'

maplibregl.setWorkerUrl(
  new URL('maplibre-gl/dist/maplibre-gl-csp-worker.js', import.meta.url).href,
)
import 'maplibre-gl/dist/maplibre-gl.css'
import { useEffect, useRef } from 'react'
import { SNAPSHOT } from '../../data/operationalSnapshot'
import { useDashboard } from '../../app/store'

export function GridMap({ height = '100%' }: { height?: string }) {
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const regionId = useDashboard((s) => s.regionId)
  const substationId = useDashboard((s) => s.substationId)
  const locale = useDashboard((s) => s.locale)

  useEffect(() => {
    if (!container.current || mapRef.current) return
    const map = new maplibregl.Map({
      container: container.current,
      style: {
        version: 8,
        sources: {},
        layers: [
          { id: 'bg', type: 'background', paint: { 'background-color': '#001F5E' } },
        ],
      },
      center: [45.5, 24.5],
      zoom: 4.8,
      attributionControl: false,
    })
    mapRef.current = map

    map.on('load', async () => {
      const res = await fetch('/maps/saudi-regions.geojson')
      const geo = await res.json()
      map.addSource('regions', { type: 'geojson', data: geo })
      map.addLayer({
        id: 'regions-fill',
        type: 'fill',
        source: 'regions',
        paint: {
          'fill-color': '#0066CC',
          'fill-opacity': 0.35,
        },
      })
      map.addLayer({
        id: 'regions-line',
        type: 'line',
        source: 'regions',
        paint: { 'line-color': '#E6F2FF', 'line-width': 1 },
      })

      const points = {
        type: 'FeatureCollection',
        features: SNAPSHOT.substations.map((s) => ({
          type: 'Feature',
          properties: {
            id: s.id,
            status: s.status,
            name: locale === 'ar' ? s.nameAr : s.nameEn,
          },
          geometry: { type: 'Point', coordinates: [s.lng, s.lat] },
        })),
      }
      map.addSource('substations', { type: 'geojson', data: points as FeatureCollection })
      map.addLayer({
        id: 'substations',
        type: 'circle',
        source: 'substations',
        paint: {
          'circle-radius': 8,
          'circle-color': [
            'match',
            ['get', 'status'],
            'outage',
            '#C62828',
            'constrained',
            '#F57C00',
            'elevated',
            '#FBC02D',
            '#1FBC8E',
          ],
        },
      })

      map.on('click', 'regions-fill', (e: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
        const id = e.features?.[0]?.properties?.id as string
        if (id) useDashboard.getState().selectRegion(id)
      })
      map.on('click', 'substations', (e: maplibregl.MapMouseEvent & { features?: maplibregl.MapGeoJSONFeature[] }) => {
        const id = e.features?.[0]?.properties?.id as string
        if (id) useDashboard.getState().selectSubstation(id)
      })
    })

    return () => {
      map.remove()
      mapRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- map init once
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map?.isStyleLoaded()) return
    if (substationId) {
      const ss = SNAPSHOT.substations.find((s) => s.id === substationId)
      if (ss) map.flyTo({ center: [ss.lng, ss.lat], zoom: 9.5, duration: 800 })
    } else if (regionId) {
      const center: Record<string, [number, number]> = {
        riyadh: [46.7, 24.7],
        eastern: [49.8, 26.4],
        makkah: [39.8, 21.4],
      }
      const c = center[regionId] ?? [45.5, 24.5]
      map.flyTo({ center: c, zoom: 6.2, duration: 800 })
    }
  }, [regionId, substationId])

  return (
    <div
      ref={container}
      className="w-full rounded-xl overflow-hidden border border-se-border"
      style={{ height, minHeight: 360 }}
      role="application"
      aria-label="Saudi grid map"
    />
  )
}
