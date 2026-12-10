import { useMemo } from 'react'
import { CARGO_HUBS } from '../../data/aviation/cargo'
import { AIRPORTS } from '../../data/aviation/master'
import { opsDay } from '../../data/aviation/operations'
import { HAJJ_DATES } from '../../domain/models/hajjModel'
import { riskBand, riskRanking, type RiskBand } from '../../domain/models/risk'
import type { Airport, RegionId } from '../../domain/types'
import { clockDay, useApp, type MapLayer } from '../../app/store'
import { BAND_COLOR, utilColor } from '../shared/ui'

export interface AirportMark {
  a: Airport
  score: number
  band: RiskBand
  paxToday: number
  utilToday: number
  delayed: number
  otp: number
  cargoKt: number
  cargoUtil?: number
  color: string
  /** Marker radius in px at kingdom zoom. */
  r: number
}

const BAND_RANK: Record<RiskBand, number> = { normal: 0, watch: 1, high: 2, critical: 3 }

export function markFor(layer: MapLayer, m: Omit<AirportMark, 'color' | 'r'>): Pick<AirportMark, 'color' | 'r'> {
  if (layer === 'traffic') return { color: utilColor(m.utilToday), r: 4 + Math.sqrt(m.paxToday / 1000) * 1.6 }
  if (layer === 'cargo') return { color: m.cargoUtil === undefined ? '#9FB3C8' : utilColor(m.cargoUtil), r: 3 + Math.sqrt(m.cargoKt) * 0.9 }
  if (layer === 'network') return { color: m.a.hajj ? 'var(--color-se-blue)' : '#9FB3C8', r: 4 + Math.sqrt(m.a.pax2025M) * 2.2 }
  return { color: BAND_COLOR[m.band], r: 4 + Math.sqrt(m.a.pax2025M) * 2.2 }
}

/** Airport markers for the selected layer and the simulated day on the clock. */
export function useMapData() {
  const clockMs = useApp((s) => s.clockMs)
  const layer = useApp((s) => s.layer)
  const day = Math.min(HAJJ_DATES.length - 1, clockDay(clockMs))
  return useMemo(() => {
    const date = HAJJ_DATES[day]
    const risk = new Map(riskRanking().map((r) => [r.airportId, r]))
    const airports: AirportMark[] = AIRPORTS.map((a) => {
      const o = opsDay(a.id, date)
      const r = risk.get(a.id)
      const hub = CARGO_HUBS.find((h) => h.airportId === a.id)
      const base = {
        a,
        score: r?.score ?? 0,
        band: riskBand(r?.score ?? 0),
        paxToday: o?.pax ?? 0,
        utilToday: o ? o.pax / o.capacity : 0,
        delayed: o?.delayedDepartures ?? 0,
        otp: o?.otp ?? 1,
        cargoKt: a.cargo2025Kt,
        cargoUtil: hub?.warehouseUtil,
      }
      return { ...base, ...markFor(layer, base) }
    }).sort((x, y) => y.r - x.r)
    const regionBand: Partial<Record<RegionId, RiskBand>> = {}
    for (const m of airports) {
      const cur = regionBand[m.a.regionId]
      if (!cur || BAND_RANK[m.band] > BAND_RANK[cur]) regionBand[m.a.regionId] = m.band
    }
    return { airports, regionBand, date, day, layer }
  }, [day, layer])
}

export type MapData = ReturnType<typeof useMapData>

export const REGION_FILL: Record<RiskBand, string> = { critical: '#FBE1DE', high: '#FBE7C7', watch: '#FBF1D3', normal: '#FFFFFF' }
