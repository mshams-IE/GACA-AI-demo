import * as maplibregl from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url'
import type { FeatureCollection, LineString, Point } from 'geojson'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { airportById, RAIL_CORRIDORS, RAIL_STATIONS } from '../../data/aviation/master'
import { GEO_ATTRIBUTION, KSA_BBOX, NEIGHBOURS_GEO, REGIONS_GEO } from '../../data/geo'
import { useT } from '../../app/i18n'
import { useApp } from '../../app/store'
import { toHex, useBrandStore } from '../../app/brand'
import { AirportPopover, BackToKingdom, LayerSwitch, Legend } from './MapOverlays'
import { SvgMap } from './SvgMap'
import { REGION_FILL, useMapData, type MapData } from './useMapData'

function resolveWorkerUrl(url: string) {
  if (!url.startsWith('data:')) return url
  const [, meta, body] = url.match(/^data:([^,]*),(.*)$/s) ?? []
  const isB64 = meta?.includes('base64')
  const text = isB64 ? atob(body) : decodeURIComponent(body)
  const bytes = isB64 ? Uint8Array.from(text, (c) => c.charCodeAt(0)) : new TextEncoder().encode(text)
  return URL.createObjectURL(new Blob([bytes], { type: 'text/javascript' }))
}
maplibregl.setWorkerUrl(resolveWorkerUrl(workerUrl))

export function webglAvailable() {
  try {
    const c = document.createElement('canvas')
    return !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    return false
  }
}

const PAD = { top: 70, bottom: 40, left: 40, right: 40 }
const KSA = KSA_BBOX as [number, number, number, number]
const MAKKAH: [number, number] = [39.826, 21.4225]

function airportGeo(data: MapData, report: boolean): FeatureCollection<Point> {
  return {
    type: 'FeatureCollection',
    features: data.airports.map((m) => ({
      type: 'Feature',
      id: m.a.id,
      properties: { id: m.a.id, color: report ? '#9FB3C8' : toHex(m.color), r: m.r, pulse: !report && data.layer === 'risk' && m.band === 'critical' ? 1 : 0 },
      geometry: { type: 'Point', coordinates: m.a.coordinates },
    })),
  }
}

function railGeo(): FeatureCollection<LineString> {
  return {
    type: 'FeatureCollection',
    features: [
      ...RAIL_CORRIDORS.map((c) => ({
        type: 'Feature' as const,
        properties: { color: c.color, kind: 'rail' },
        geometry: { type: 'LineString' as const, coordinates: c.stationIds.map((id) => RAIL_STATIONS.find((s) => s.id === id)!.coordinates) },
      })),
      { type: 'Feature' as const, properties: { color: '#C9A227', kind: 'bus' }, geometry: { type: 'LineString' as const, coordinates: [airportById('JED')!.coordinates, MAKKAH] } },
    ],
  }
}

/** MapLibre paint cannot read CSS variables: rebuild the map when the brand changes. */
export function AviationMap(props: { compact?: boolean }) {
  const brand = useBrandStore((s) => s.brand)
  const [webgl] = useState(webglAvailable)
  const [failed, setFailed] = useState(false)
  if (!webgl || failed) return <SvgMap {...props} />
  return <MapLibreView key={brand} compact={!!props.compact} onFail={() => setFailed(true)} />
}

function MapLibreView({ compact, onFail }: { compact: boolean; onFail: () => void }) {
  const { p, locale } = useT()
  const container = useRef<HTMLDivElement>(null)
  const mapRef = useRef<maplibregl.Map | null>(null)
  const [labels, setLabels] = useState<{ el: HTMLDivElement; id: string }[]>([])
  const [popup, setPopup] = useState<string | null>(null)
  const data = useMapData()
  const report = useApp((s) => s.view === 'report')
  const airportId = useApp((s) => s.airportId)
  const mapCommand = useApp((s) => s.mapCommand)
  const [loaded, setLoaded] = useState(false)
  const [zoom, setZoom] = useState(4.5)

  useEffect(() => {
    if (!container.current) return
    let map: maplibregl.Map
    try {
      map = new maplibregl.Map({
        container: container.current,
        style: {
          version: 8,
          sources: {
            neighbours: { type: 'geojson', data: NEIGHBOURS_GEO, attribution: NEIGHBOURS_GEO.attribution },
            regions: { type: 'geojson', data: REGIONS_GEO, promoteId: 'id', attribution: GEO_ATTRIBUTION },
            rail: { type: 'geojson', data: railGeo() },
            airports: { type: 'geojson', data: { type: 'FeatureCollection', features: [] } },
          },
          layers: [
            { id: 'bg', type: 'background', paint: { 'background-color': '#DCEAF8' } },
            { id: 'land', type: 'fill', source: 'neighbours', paint: { 'fill-color': '#EEF1F6' } },
            { id: 'land-line', type: 'line', source: 'neighbours', paint: { 'line-color': '#C5CFDD', 'line-width': 0.6 } },
            { id: 'region-fill', type: 'fill', source: 'regions', paint: { 'fill-color': ['coalesce', ['feature-state', 'fill'], '#FFFFFF'] } },
            { id: 'region-line', type: 'line', source: 'regions', paint: { 'line-color': '#9FB3D1', 'line-width': 1 } },
            {
              id: 'rail-line',
              type: 'line',
              source: 'rail',
              layout: { visibility: 'none', 'line-join': 'round' },
              paint: { 'line-color': ['get', 'color'], 'line-width': ['interpolate', ['linear'], ['zoom'], 4, 3, 9, 6], 'line-dasharray': ['case', ['==', ['get', 'kind'], 'bus'], ['literal', [2, 1.5]], ['literal', [1, 0]]] },
            },
            {
              id: 'airport-halo',
              type: 'circle',
              source: 'airports',
              filter: ['==', ['get', 'pulse'], 1],
              paint: { 'circle-color': ['get', 'color'], 'circle-radius': ['*', ['get', 'r'], 2.1], 'circle-opacity': 0.22, 'circle-blur': 0.6 },
            },
            {
              id: 'airport',
              type: 'circle',
              source: 'airports',
              paint: {
                'circle-color': ['get', 'color'],
                'circle-opacity': 0.9,
                'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, ['get', 'r'], 9, ['*', ['get', 'r'], 2]],
                'circle-stroke-color': ['case', ['boolean', ['feature-state', 'selected'], false], '#0B2A4A', '#FFFFFF'],
                'circle-stroke-width': ['case', ['boolean', ['feature-state', 'selected'], false], 3, 2],
              },
            },
          ],
        },
        bounds: KSA,
        fitBoundsOptions: { padding: compact ? 20 : PAD },
        minZoom: 3,
        maxZoom: 12,
        renderWorldCopies: false,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
      })
    } catch {
      onFail()
      return
    }
    mapRef.current = map
    map.on('error', (e) => {
      if (String(e.error?.message ?? '').toLowerCase().includes('webgl')) onFail()
    })
    map.on('zoom', () => setZoom(map.getZoom()))
    map.on('click', 'airport', (e) => {
      const id = e.features?.[0]?.properties?.id as string | undefined
      if (!id) return
      useApp.getState().selectAirport(id, { fly: false })
      setPopup(id)
    })
    map.on('mouseenter', 'airport', () => (map.getCanvas().style.cursor = 'pointer'))
    map.on('mouseleave', 'airport', () => (map.getCanvas().style.cursor = ''))
    map.on('load', () => {
      setLoaded(true)
      setLabels(
        data.airports.map((m) => {
          const el = document.createElement('div')
          new maplibregl.Marker({ element: el, anchor: 'bottom', offset: [0, -m.r - 2] }).setLngLat(m.a.coordinates).addTo(map)
          return { el, id: m.a.id }
        }),
      )
    })
    return () => {
      map.remove()
      mapRef.current = null
    }
    // Built once per brand; data is pushed below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded) return
    ;(map.getSource('airports') as maplibregl.GeoJSONSource).setData(airportGeo(data, report))
    map.setLayoutProperty('rail-line', 'visibility', data.layer === 'network' || !!airportId ? 'visible' : 'none')
    for (const f of REGIONS_GEO.features) {
      const band = data.regionBand[f.properties.id as keyof typeof data.regionBand]
      map.setFeatureState({ source: 'regions', id: f.properties.id }, { fill: data.layer === 'risk' && !report && band ? REGION_FILL[band] : '#FFFFFF' })
    }
    for (const m of data.airports) map.setFeatureState({ source: 'airports', id: m.a.id }, { selected: m.a.id === airportId })
  }, [data, loaded, report, airportId])

  useEffect(() => {
    const map = mapRef.current
    if (!map || !loaded || !mapCommand) return
    const a = mapCommand.kind === 'airport' && mapCommand.id ? airportById(mapCommand.id) : undefined
    if (a) map.flyTo({ center: a.coordinates, zoom: 8, duration: 1400 })
    else map.fitBounds(KSA, { padding: PAD, duration: 1200 })
  }, [mapCommand, loaded])

  const pop = popup ? data.airports.find((m) => m.a.id === popup) : undefined
  return (
    <div className="relative h-full w-full overflow-hidden rounded-[inherit]" data-testid="aviation-map" data-renderer="maplibre">
      <div ref={container} dir="ltr" style={{ position: 'absolute', inset: 0 }} />
      {labels.map(({ el, id }) => {
        const m = data.airports.find((x) => x.a.id === id)!
        const visible = m.a.pax2025M >= 5 || zoom >= 6.5
        return createPortal(
          <div className="map-label pointer-events-none text-[0.74rem] font-bold text-se-navy" style={{ display: visible ? 'block' : 'none' }}>
            {zoom >= 7 ? p(m.a.city) : m.a.id}
          </div>,
          el,
          id,
        )
      })}
      {pop && !compact && (
        <div className="absolute end-4 top-16 z-20">
          <AirportPopover m={pop} onClose={() => setPopup(null)} />
        </div>
      )}
      {!compact && (
        <>
          <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex flex-wrap items-start justify-between gap-2" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
            <div className="pointer-events-auto flex items-center gap-2">{airportId && <BackToKingdom />}</div>
            {!report && (
              <div className="pointer-events-auto">
                <LayerSwitch />
              </div>
            )}
          </div>
          {!report && (
            <div className="pointer-events-none absolute bottom-6 right-4 z-10">
              <Legend />
            </div>
          )}
        </>
      )}
    </div>
  )
}
