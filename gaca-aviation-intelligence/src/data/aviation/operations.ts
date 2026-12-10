import type { AirportDay } from '../../domain/types'
import { BASE_CARGO_T, HAJJ_DATES, NOMINAL_CAPACITY, simulate } from '../../domain/models/hajjModel'
import { daysToArafah } from './calendar'
import { AIRPORTS, MAINTENANCE, SIM_TODAY } from './master'
import { clamp, gauss, hash, rng } from './rng'

/**
 * Daily airport operations for every airport, from 60 days before the simulated today to 8 days after
 * (actuals before today, schedule-based forecast from today). This is what a conventional daily report reads:
 * flights, delays, cancellations, passengers and utilisation. Jeddah's days from today come from the hourly Hajj
 * model so both views of Jeddah agree.
 */

const DAY = 86_400_000
const addDays = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * DAY).toISOString().slice(0, 10)
export const OPS_FIRST = addDays(SIM_TODAY, -60)
export const OPS_LAST = HAJJ_DATES[HAJJ_DATES.length - 1]

/** Growth of 2027 traffic over the 2025 calibration year. */
const GROWTH_2027 = 1.155
/** Hajj-season capacity: airports open Hajj terminals and extended rosters. */
/**
 * Declared operational capacity over annual design capacity: airports run extended hours, remote stands and
 * temporary Hajj facilities. Madinah and Dammam already operate far above design (GACA reports 137% and 112% for 2025).
 */
const OPS_FACTOR: Record<string, number> = { MED: 1.75, DMM: 1.35, RUH: 1.15, TIF: 1.4, YNB: 1.4 }
const HAJJ_INTENSITY: Record<string, number> = { JED: 0.55, MED: 0.1, TIF: 0.35, YNB: 0.25, RUH: 0.08, DMM: 0.06 }

/** A dust event across central Arabia overnight into today drives Riyadh's delays (flow control, low visibility). */
export const WEATHER_EVENTS: { airportId: string; date: string; otpHit: number; label: { en: string; ar: string } }[] = [
  { airportId: 'RUH', date: SIM_TODAY, otpHit: 0.22, label: { en: 'Dust and low visibility, ATC flow control 03:00–09:00', ar: 'غبار وانخفاض الرؤية وتنظيم الحركة الجوية 03:00–09:00' } },
  { airportId: 'RUH', date: addDays(SIM_TODAY, -1), otpHit: 0.08, label: { en: 'Dust advisory, evening', ar: 'تنبيه غبار مساءً' } },
  { airportId: 'ELQ', date: SIM_TODAY, otpHit: 0.12, label: { en: 'Dust and low visibility', ar: 'غبار وانخفاض الرؤية' } },
  { airportId: 'DMM', date: addDays(SIM_TODAY, -9), otpHit: 0.15, label: { en: 'Fog, morning departures held', ar: 'ضباب وتعليق رحلات الصباح' } },
]

function hajjFactor(id: string, date: string) {
  const w = HAJJ_INTENSITY[id] ?? 0
  if (!w) return 1
  const d = daysToArafah(date)
  // Arrivals build from day -25 to day -6; departures from day +3 to +20.
  const arr = d >= -25 && d <= -4 ? Math.sin(((d + 25) / 21) * Math.PI) : 0
  const dep = d >= 2 && d <= 22 ? Math.sin(((d - 2) / 20) * Math.PI) : 0
  return 1 + w * Math.max(arr, dep)
}

function capacityLoss(id: string, date: string) {
  return MAINTENANCE.filter((m) => m.airportId === id && m.fromDate <= date && date <= m.toDate).reduce((s, m) => s + m.capacityLoss, 0)
}

const jedModel = simulate()

function build(): AirportDay[] {
  const out: AirportDay[] = []
  for (const a of AIRPORTS) {
    const base = (a.pax2025M * 1e6 * GROWTH_2027) / 365
    const r = rng(hash(`ops-${a.id}`))
    for (let i = 0; ; i++) {
      const date = addDays(OPS_FIRST, i)
      if (date > OPS_LAST) break
      const wd = new Date(`${date}T00:00:00Z`).getUTCDay()
      const weekday = wd === 4 || wd === 6 ? 1.05 : wd === 2 ? 0.95 : 1
      const noise = 1 + 0.025 * gauss(r)
      let pax = base * weekday * hajjFactor(a.id, date) * noise
      let capacity = (a.capacityM * 1e6 * (OPS_FACTOR[a.id] ?? 1.2)) / 365 - capacityLoss(a.id, date)
      let pxi = 0
      let cargoT = ((a.cargo2025Kt * 1000 * 1.15) / 365) * (1 + 0.04 * gauss(r))
      const hd = HAJJ_DATES.indexOf(date)
      if (a.id === 'JED' && hd >= 0) {
        const d = jedModel.days[hd]
        pax = d.demand
        capacity = d.capacity
        pxi = d.pxi
        cargoT = BASE_CARGO_T[hd]
      } else if (a.id === 'JED') {
        capacity = NOMINAL_CAPACITY - capacityLoss(a.id, date)
      }
      const util = pax / capacity
      const weather = WEATHER_EVENTS.find((w) => w.airportId === a.id && w.date === date)?.otpHit ?? 0
      const flights = Math.round(pax / (a.category === 'hub' ? 158 : a.category === 'international' ? 120 : 90))
      // Before the queue builds, Jeddah runs on time: the conventional report sees nothing wrong.
      const otp = clamp(0.9 - 0.45 * Math.max(0, Math.min(util, 1.05) - 0.88) - weather + 0.02 * gauss(r), 0.55, 0.96)
      const departures = Math.round(flights / 2)
      const delayedDepartures = Math.round(departures * (1 - otp))
      const cancellations = Math.round(departures * (weather * 0.12 + 0.004 + 0.002 * Math.abs(gauss(r))))
      const arrivals = Math.round(pax * (hd >= 0 && a.id === 'JED' ? jedModel.days[hd].arrivals / jedModel.days[hd].demand : 0.5))
      out.push({
        airportId: a.id,
        date,
        scheduledFlights: flights,
        pax: Math.round(pax),
        arrivals,
        departures: Math.round(pax) - arrivals,
        capacity: Math.round(capacity),
        delayedDepartures,
        cancellations,
        otp: Math.round(otp * 1000) / 1000,
        avgDelayMin: Math.round(22 + 60 * weather + 25 * Math.max(0, util - 0.95) + 3 * gauss(r)),
        pxi: pxi || Math.round(clamp(88 - 30 * Math.max(0, util - 0.95) - 40 * weather + 2 * gauss(r), 50, 94)),
        complaints: Math.round((pax / 10_000) * (1.2 + 4 * weather + 3 * Math.max(0, util - 1)) * (1 + 0.15 * gauss(r))),
        cargoTonnes: Math.round(cargoT),
      })
    }
  }
  return out
}

export const OPS: AirportDay[] = build()

export const opsDay = (airportId: string, date: string) => OPS.find((o) => o.airportId === airportId && o.date === date)
export const opsFor = (airportId: string) => OPS.filter((o) => o.airportId === airportId)
export const opsOn = (date: string) => OPS.filter((o) => o.date === date)
export { addDays }
