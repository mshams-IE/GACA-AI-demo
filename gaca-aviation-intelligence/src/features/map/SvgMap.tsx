import { useMemo, useState } from 'react'
import { AIRPORTS, airportById, RAIL_CORRIDORS, RAIL_STATIONS } from '../../data/aviation/master'
import { KSA_BBOX, REGIONS_GEO, type BBox } from '../../data/geo'
import { useT } from '../../app/i18n'
import { useApp } from '../../app/store'
import { AirportPopover, BackToKingdom, LayerSwitch, Legend } from './MapOverlays'
import { REGION_FILL, useMapData } from './useMapData'

const W = 1000
const H = 760

export function projector(bb: BBox, w = W, h = H) {
  const [x0, y0, x1, y1] = bb
  const midLat = ((y0 + y1) / 2) * (Math.PI / 180)
  const kx = Math.cos(midLat)
  const sx = w / ((x1 - x0) * kx)
  const sy = h / (y1 - y0)
  const s = Math.min(sx, sy) * 0.92
  const ox = (w - (x1 - x0) * kx * s) / 2
  const oy = (h - (y1 - y0) * s) / 2
  return ([lng, lat]: number[]) => [ox + (lng - x0) * kx * s, oy + (y1 - lat) * s] as [number, number]
}

const MAKKAH: [number, number] = [39.826, 21.4225]

/** Real ADM1 geometry rendered as SVG: works without WebGL, tiles or network. */
export function SvgMap({ compact = false }: { compact?: boolean }) {
  const { p, locale } = useT()
  const data = useMapData()
  const layer = data.layer
  const airportId = useApp((s) => s.airportId)
  const report = useApp((s) => s.view === 'report')
  const [popup, setPopup] = useState<string | null>(null)

  const view: BBox = useMemo(() => {
    const a = airportId ? airportById(airportId) : undefined
    if (a) return [a.coordinates[0] - 2.2, a.coordinates[1] - 1.6, a.coordinates[0] + 2.2, a.coordinates[1] + 1.6]
    return KSA_BBOX
  }, [airportId])
  const proj = useMemo(() => projector(view), [view])
  const zoomed = !!airportId

  const paths = useMemo(
    () =>
      REGIONS_GEO.features.map((f) => {
        const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates
        const d = polys.map((poly) => poly.map((ring) => 'M' + ring.map((pt) => proj(pt).map((v) => v.toFixed(1)).join(',')).join('L') + 'Z').join('')).join('')
        return { id: f.properties.id, d }
      }),
    [proj],
  )
  const showRisk = layer === 'risk' && !report
  const pop = popup ? data.airports.find((m) => m.a.id === popup) : undefined

  return (
    <div className="relative h-full w-full overflow-hidden rounded-[inherit] bg-[#DCEAF8]" data-testid="aviation-map" data-renderer="svg">
      <svg viewBox={`0 0 ${W} ${H}`} className="h-full w-full" preserveAspectRatio="xMidYMid meet" role="img" aria-label="map">
        {paths.map(({ id, d }) => {
          const band = data.regionBand[id as keyof typeof data.regionBand]
          return <path key={id} d={d} fill={showRisk && band ? REGION_FILL[band] : '#FFFFFF'} stroke="#9FB3D1" strokeWidth={1} />
        })}
        {(layer === 'network' || zoomed) &&
          RAIL_CORRIDORS.map((c) => {
            const pts = c.stationIds.map((id) => proj(RAIL_STATIONS.find((s) => s.id === id)!.coordinates))
            return <polyline key={c.id} points={pts.map((pt) => pt.join(',')).join(' ')} fill="none" stroke={c.color} strokeWidth={layer === 'network' ? 4 : 2.5} strokeLinejoin="round" data-testid={`rail-${c.id}`} />
          })}
        {layer === 'network' &&
          (() => {
            const a = proj(airportById('JED')!.coordinates)
            const b = proj(MAKKAH)
            return <line x1={a[0]} y1={a[1]} x2={b[0]} y2={b[1]} stroke="#C9A227" strokeWidth={3} strokeDasharray="7 5" />
          })()}
        {data.airports.map((m) => {
          const [x, y] = proj(m.a.coordinates)
          if (x < -20 || y < -20 || x > W + 20 || y > H + 20) return null
          const sel = airportId === m.a.id
          const color = report ? '#9FB3C8' : m.color
          const r = (zoomed ? 1.6 : 1) * m.r
          return (
            <g
              key={m.a.id}
              className="cursor-pointer"
              data-testid={`airport-marker-${m.a.id}`}
              onClick={() => {
                useApp.getState().selectAirport(m.a.id, { fly: false })
                setPopup(m.a.id)
              }}
            >
              {showRisk && m.band === 'critical' && <circle cx={x} cy={y} r={r + 7} fill="none" stroke={color} strokeWidth={2} opacity={0.45} className="pulse-svg" />}
              <circle cx={x} cy={y} r={r} fill={color} fillOpacity={0.88} stroke={sel ? 'var(--color-se-navy)' : '#fff'} strokeWidth={sel ? 3 : 2} />
              {(m.a.pax2025M >= 5 || zoomed) && (
                <text x={x} y={y - r - 5} textAnchor="middle" fontSize={zoomed ? 15 : 12.5} fontWeight={700} fill="var(--color-se-navy)" stroke="#fff" strokeWidth={3} paintOrder="stroke" style={{ pointerEvents: 'none' }}>
                  {zoomed ? p(m.a.city) : m.a.id}
                </text>
              )}
            </g>
          )
        })}
        {zoomed &&
          RAIL_STATIONS.filter((s) => !AIRPORTS.some((a) => a.id === s.airportId)).map((s) => {
            const [x, y] = proj(s.coordinates)
            return (
              <g key={s.id} style={{ pointerEvents: 'none' }}>
                <rect x={x - 4} y={y - 4} width={8} height={8} fill="#fff" stroke="#2E7D32" strokeWidth={2} />
                <text x={x + 8} y={y + 4} fontSize={12} fill="#2E5E30">
                  {p(s.name)}
                </text>
              </g>
            )
          })}
      </svg>
      {pop && !compact && (
        <div className="absolute end-4 top-16 z-20">
          <AirportPopover m={pop} onClose={() => setPopup(null)} />
        </div>
      )}
      {!compact && (
        <>
          <div className="pointer-events-none absolute inset-x-4 top-4 z-10 flex flex-wrap items-start justify-between gap-2" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
            <div className="pointer-events-auto flex items-center gap-2">{zoomed && <BackToKingdom />}</div>
            {!report && (
              <div className="pointer-events-auto">
                <LayerSwitch />
              </div>
            )}
          </div>
          {!report && (
            <div className="pointer-events-none absolute bottom-4 right-4 z-10">
              <Legend />
            </div>
          )}
          <div className="absolute bottom-1 end-2 text-[10px] text-muted">geoBoundaries (ODbL)</div>
        </>
      )}
    </div>
  )
}
