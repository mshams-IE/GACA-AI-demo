import type { Bilingual } from '../../domain/types'
import { annualCargo } from './monthly'

/**
 * SAL cargo hubs (synthetic). Annual handling capacity, warehouse utilisation, dwell times, service levels and
 * commodity mix for the four hubs that carry almost all of the Kingdom's air cargo. 2026 volumes come from the
 * monthly history so cargo figures agree everywhere in the app.
 */

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export interface CargoHub {
  airportId: string
  /** Annual handling capacity (tonnes). */
  capacityT: number
  volume2026T: number
  warehouseUtil: number
  importDwellH: number
  exportDwellH: number
  /** Share of shipments within the service-level agreement. */
  slaMet: number
  ecommerceShare: number
  /** Growth of 2026 over 2025. */
  growth: number
  bottleneck: Bilingual
}

const HUB_META: Record<string, Omit<CargoHub, 'airportId' | 'volume2026T' | 'growth'>> = {
  RUH: { capacityT: 560_000, warehouseUtil: 0.91, importDwellH: 52, exportDwellH: 19, slaMet: 0.86, ecommerceShare: 0.31, bottleneck: L('Import warehouse and customs inspection at peak', 'مستودع الواردات والتفتيش الجمركي في الذروة') },
  JED: { capacityT: 520_000, warehouseUtil: 0.84, importDwellH: 46, exportDwellH: 22, slaMet: 0.9, ecommerceShare: 0.24, bottleneck: L('Shared ground-handling equipment in Hajj peaks', 'معدات المناولة المشتركة في ذروة الحج') },
  DMM: { capacityT: 330_000, warehouseUtil: 0.71, importDwellH: 38, exportDwellH: 16, slaMet: 0.93, ecommerceShare: 0.18, bottleneck: L('Spare capacity; freighter connectivity is the limit', 'طاقة فائضة؛ ربط طائرات الشحن هو القيد') },
  MED: { capacityT: 60_000, warehouseUtil: 0.78, importDwellH: 30, exportDwellH: 14, slaMet: 0.92, ecommerceShare: 0.12, bottleneck: L('Belly capacity only', 'سعة بطون الطائرات فقط') },
}

const c2025 = (id: string) => annualCargo(id)[2025]
const c2026 = (id: string) => annualCargo(id)[2026]

export const CARGO_HUBS: CargoHub[] = Object.entries(HUB_META).map(([airportId, m]) => ({
  airportId,
  ...m,
  volume2026T: c2026(airportId),
  growth: c2026(airportId) / c2025(airportId) - 1,
}))

export const COMMODITIES: { id: string; label: Bilingual; share: number; growth: number }[] = [
  { id: 'ecom', label: L('E-commerce parcels', 'طرود التجارة الإلكترونية'), share: 0.24, growth: 0.21 },
  { id: 'pharma', label: L('Pharmaceuticals (temperature-controlled)', 'الأدوية (مبردة)'), share: 0.09, growth: 0.14 },
  { id: 'perish', label: L('Perishables and food', 'المواد سريعة التلف والأغذية'), share: 0.17, growth: 0.07 },
  { id: 'industrial', label: L('Industrial and machinery', 'المعدات الصناعية'), share: 0.21, growth: 0.05 },
  { id: 'electronics', label: L('Electronics', 'الإلكترونيات'), share: 0.14, growth: 0.09 },
  { id: 'general', label: L('General cargo and mail', 'الشحن العام والبريد'), share: 0.15, growth: 0.03 },
]

export interface CargoLevers {
  demandPct: number
  /** Extra handling shifts at Riyadh and Jeddah (%). */
  shiftsPct: number
  /** Digital pre-clearance cuts import dwell (%). */
  preclearancePct: number
  /** Share of Riyadh freighter growth routed through Dammam (%). */
  rerouteDmmPct: number
}

/** Hub utilisation under a demand change and three levers. Dwell reduction frees warehouse space proportionally. */
export function cargoScenario(lv: CargoLevers) {
  const hubs = CARGO_HUBS.map((h) => {
    let vol = h.volume2026T * (1 + lv.demandPct / 100)
    if (h.airportId === 'RUH') vol -= (h.volume2026T * (lv.demandPct / 100) * lv.rerouteDmmPct) / 100
    if (h.airportId === 'DMM') vol += (CARGO_HUBS.find((x) => x.airportId === 'RUH')!.volume2026T * (lv.demandPct / 100) * lv.rerouteDmmPct) / 100
    const shift = h.airportId === 'RUH' || h.airportId === 'JED' ? 1 + lv.shiftsPct / 100 : 1
    const dwell = 1 + (0.5 * lv.preclearancePct) / 100
    const cap = h.capacityT * shift * dwell
    return { airportId: h.airportId, volume: vol, capacity: cap, util: vol / cap, warehouse: Math.min(1.3, (h.warehouseUtil * (vol / h.volume2026T)) / dwell) }
  })
  const cost = lv.shiftsPct * 0.6 + lv.preclearancePct * 0.25 + lv.rerouteDmmPct * 0.15
  return { hubs, costSarM: Math.round(cost * 10) / 10, worst: hubs.reduce((a, b) => (b.util > a.util ? b : a)) }
}
