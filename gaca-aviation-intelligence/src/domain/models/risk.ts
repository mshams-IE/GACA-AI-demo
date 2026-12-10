import { AIRPORTS, MAINTENANCE, SIM_TODAY } from '../../data/aviation/master'
import { addDays, opsDay } from '../../data/aviation/operations'
import { CARGO_CAPACITY_T, simulate } from './hajjModel'
import type { Bilingual, OrgId } from '../types'
import { dayLabel } from '../dates'

/**
 * Two rankings of the same airports.
 *
 * - The conventional view ranks by what already happened: delayed departures in the last day.
 * - The intelligence view scores emerging risk over the next seven days by combining seven factors, each read from
 *   a different provider's data. The score is a transparent weighted sum (0–100); every factor shows its
 *   contribution, so the ranking can be explained line by line. It is a prioritisation aid, not a probability.
 */

const L = (en: string, ar: string): Bilingual => ({ en, ar })
const clamp01 = (x: number) => Math.max(0, Math.min(1, x))
export const HORIZON = 7

export type FactorId = 'capacity' | 'trend' | 'maintenance' | 'rail' | 'ground' | 'cargo' | 'experience'

export const FACTORS: Record<FactorId, { label: Bilingual; owner: OrgId; weight: number; dataset: string }> = {
  capacity: { label: L('Forecast terminal utilisation', 'الإشغال المتوقع للصالات'), owner: 'airports', weight: 0.22, dataset: 'airports.flight_schedule' },
  trend: { label: L('Rise from today to the peak', 'الارتفاع من اليوم إلى الذروة'), owner: 'airports', weight: 0.14, dataset: 'airports.ops_daily' },
  maintenance: { label: L('Planned maintenance capacity loss', 'فقد الطاقة بسبب الصيانة المخططة'), owner: 'matarat', weight: 0.12, dataset: 'matarat.maintenance_plan' },
  rail: { label: L('Haramain seat gap at the airport station', 'فجوة مقاعد قطار الحرمين في محطة المطار'), owner: 'sar', weight: 0.13, dataset: 'sar.haramain_seats' },
  ground: { label: L('Hajj bus capacity gap', 'فجوة طاقة حافلات الحج'), owner: 'motls', weight: 0.13, dataset: 'motls.hajj_bus_plan' },
  cargo: { label: L('Cargo load on shared ground handling', 'حمل الشحن على المناولة الأرضية المشتركة'), owner: 'sal', weight: 0.12, dataset: 'sal.gse_pool' },
  experience: { label: L('Forecast passenger experience drop', 'التراجع المتوقع في تجربة المسافر'), owner: 'airports', weight: 0.14, dataset: 'airports.passenger_feedback' },
}
export const FACTOR_IDS = Object.keys(FACTORS) as FactorId[]

export interface Contribution {
  factor: FactorId
  /** Normalised factor 0–1. */
  value: number
  /** Points contributed to the 0–100 score. */
  points: number
  detail: Bilingual
}

export interface AirportRisk {
  airportId: string
  score: number
  contributions: Contribution[]
  /** Organisations whose data contributes at least 3 points. */
  entities: OrgId[]
  todayUtil: number
  peakUtil: number
  peakDate: string
  todayDelayed: number
  todayOtp: number
  todayPxi: number
  forecastPxi: number
}

const fmtPct = (x: number) => `${Math.round(x * 100)}%`
const n = (x: number) => Math.round(x).toLocaleString('en-US')

let cache: AirportRisk[] | undefined

export function riskRanking(): AirportRisk[] {
  if (cache) return cache
  const jed = simulate()
  const out: AirportRisk[] = []
  for (const a of AIRPORTS) {
    const days = Array.from({ length: HORIZON }, (_, d) => opsDay(a.id, addDays(SIM_TODAY, d))!)
    const today = days[0]
    const utils = days.map((d) => d.pax / d.capacity)
    const peakIdx = utils.indexOf(Math.max(...utils))
    const peak = utils[peakIdx]
    const todayUtil = utils[0]
    const maint = MAINTENANCE.filter((m) => m.airportId === a.id && m.fromDate <= addDays(SIM_TODAY, HORIZON - 1) && m.toDate >= SIM_TODAY)
    const lossShare = maint.reduce((s, m) => s + m.capacityLoss, 0) / Math.max(1, days[peakIdx].capacity + maint.reduce((s, m) => s + m.capacityLoss, 0))
    const c: Record<FactorId, { v: number; detail: Bilingual }> = {
      capacity: { v: clamp01((peak - 0.85) / 0.35), detail: L(`Peak ${fmtPct(peak)} of declared capacity on ${dayLabel(days[peakIdx].date).en}`, `الذروة ${fmtPct(peak)} من الطاقة المعلنة في ${dayLabel(days[peakIdx].date).ar}`) },
      trend: { v: clamp01((peak - todayUtil) / 0.3), detail: L(`From ${fmtPct(todayUtil)} today to ${fmtPct(peak)}`, `من ${fmtPct(todayUtil)} اليوم إلى ${fmtPct(peak)}`) },
      maintenance: { v: clamp01(lossShare / 0.08), detail: maint.length ? L(`${maint.length} work orders remove ${n(maint.reduce((s, m) => s + m.capacityLoss, 0))} passengers a day`, `${maint.length} أوامر عمل تخفض ${n(maint.reduce((s, m) => s + m.capacityLoss, 0))} مسافر يومياً`) : L('No planned works in the window', 'لا أعمال مخططة في النافذة') },
      rail: { v: 0, detail: L('No direct rail link at the terminal', 'لا يوجد ربط مباشر بالقطار في الصالة') },
      ground: { v: 0, detail: L('Ground transport within plan', 'النقل البري ضمن الخطة') },
      cargo: { v: a.cargo2025Kt < 30 ? 0 : clamp01((today.cargoTonnes / ((a.cargo2025Kt * 1000 * 1.5) / 365) - 0.85) / 0.25), detail: L('Cargo within handling capacity', 'الشحن ضمن طاقة المناولة') },
      experience: { v: clamp01((today.pxi - Math.min(...days.map((d) => d.pxi))) / 30), detail: L(`Experience index ${today.pxi} today, ${Math.min(...days.map((d) => d.pxi))} at worst`, `مؤشر التجربة ${today.pxi} اليوم و${Math.min(...days.map((d) => d.pxi))} في أسوأ يوم`) },
    }
    if (a.id === 'JED') {
      const win = jed.days.slice(0, HORIZON)
      const rail = Math.max(...win.map((d) => d.railDemand / d.railSeats))
      const bus = Math.max(...win.map((d) => d.busDemand / d.busSeats))
      const gse = Math.max(...win.map((d) => d.peakGseUtil))
      const cargo = Math.max(...win.map((d) => d.cargoT)) / CARGO_CAPACITY_T
      c.rail = { v: clamp01((rail - 0.9) / 0.4), detail: L(`Rail demand reaches ${fmtPct(rail)} of airport-station seats`, `يصل الطلب على القطار إلى ${fmtPct(rail)} من مقاعد محطة المطار`) }
      c.ground = { v: clamp01((bus - 0.9) / 0.3), detail: L(`Bus demand reaches ${fmtPct(bus)} of planned departures`, `يصل الطلب على الحافلات إلى ${fmtPct(bus)} من الرحلات المخططة`) }
      c.cargo = { v: clamp01((gse - 0.85) / 0.25), detail: L(`SAL cargo at ${fmtPct(cargo)} of handling capacity; shared equipment at ${fmtPct(gse)}`, `الشحن عند ${fmtPct(cargo)} من طاقة المناولة؛ والمعدات المشتركة عند ${fmtPct(gse)}`) }
    }
    const contributions = FACTOR_IDS.map((f) => ({ factor: f, value: c[f].v, points: Math.round(c[f].v * FACTORS[f].weight * 1000) / 10, detail: c[f].detail }))
    const score = Math.round(contributions.reduce((s, x) => s + x.points, 0))
    out.push({
      airportId: a.id,
      score,
      contributions,
      entities: [...new Set(contributions.filter((x) => x.points >= 3).map((x) => FACTORS[x.factor].owner))],
      todayUtil,
      peakUtil: peak,
      peakDate: days[peakIdx].date,
      todayDelayed: today.delayedDepartures,
      todayOtp: today.otp,
      todayPxi: today.pxi,
      forecastPxi: Math.min(...days.map((d) => d.pxi)),
    })
  }
  cache = out.sort((x, y) => y.score - x.score)
  return cache
}

/** The conventional report's order: most delayed departures today first. */
export function conventionalRanking() {
  return [...riskRanking()].sort((x, y) => y.todayDelayed - x.todayDelayed)
}

export const riskOf = (airportId: string) => riskRanking().find((r) => r.airportId === airportId)!

export type RiskBand = 'critical' | 'high' | 'watch' | 'normal'
export const riskBand = (score: number): RiskBand => (score >= 70 ? 'critical' : score >= 40 ? 'high' : score >= 20 ? 'watch' : 'normal')
