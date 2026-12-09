import type { MonthlyAirport } from '../../domain/types'
import { covidFactor, hajjShare, MONTH_PROFILE, ramadanShare } from './calendar'
import { AIRPORTS, PUBLISHED } from './master'
import { gauss, hash, rng } from './rng'

/**
 * Monthly airport history, January 2019 to April 2027: passengers, international passengers, aircraft movements
 * and cargo. National annual passenger totals are anchored to GACA's published figures for 2023–2025 (112M, 128M,
 * 140.9M) and to approximate public figures for 2019–2022. 2026 and 2027 are synthetic continuations.
 * Each airport's share follows its synthetic 2025 volume; seasonality adds Hajj, Ramadan/Umrah, summer and
 * pandemic effects, so the series carries the patterns a forecasting model has to learn.
 */

export const FIRST_MONTH = '2019-01'
export const LAST_ACTUAL_MONTH = '2027-04'

/** National passengers (millions) by year; 2027 is the synthetic full-year run-rate used to scale Jan–Apr. */
export const NATIONAL_PAX_M: Record<number, number> = { 2019: 101, 2020: 39, 2021: 47, 2022: 88, 2023: 112, 2024: 128, 2025: PUBLISHED.results2025.passengersM, 2026: 151.8, 2027: 162.6 }
/** National air cargo (million tonnes) by year. 2025 is published; others are synthetic. */
export const NATIONAL_CARGO_MT: Record<number, number> = { 2019: 0.95, 2020: 0.86, 2021: 0.97, 2022: 0.93, 2023: 0.99, 2024: 1.09, 2025: PUBLISHED.results2025.cargoMt, 2026: 1.27, 2027: 1.36 }

/** How strongly each airport feels the Hajj and Umrah seasons. */
const HAJJ_WEIGHT: Record<string, number> = { JED: 0.42, MED: 0.38, TIF: 0.3, YNB: 0.22, RUH: 0.05, DMM: 0.05 }
const UMRAH_WEIGHT: Record<string, number> = { JED: 0.22, MED: 0.28, TIF: 0.08, YNB: 0.05 }
/** Passengers per aircraft movement, by airport category. */
const PAX_PER_MOVE = { hub: 158, international: 120, regional: 95, domestic: 82 }
/** Airports that opened recently carry no traffic before their opening year. */
const OPENED: Record<string, number> = { RSI: 2023, NUM: 2019 }

const pad = (n: number) => String(n).padStart(2, '0')
export const monthKey = (y: number, m0: number) => `${y}-${pad(m0 + 1)}`

function airportSeason(id: string, y: number, m0: number) {
  const h = hajjShare(y, m0) * (HAJJ_WEIGHT[id] ?? 0)
  const r = ramadanShare(y, m0) * (UMRAH_WEIGHT[id] ?? 0.02)
  // Pilgrim-led airports soften the summer peak a little.
  const summer = MONTH_PROFILE[m0] - 1
  const sw = id === 'JED' || id === 'MED' ? 0.7 : 1
  return 1 + summer * sw + h + r
}

/** Airport share of national traffic in a year: emerging airports grow faster, early years lean to the hubs. */
function shareWeight(id: string, base: number, y: number) {
  if (OPENED[id] && y < OPENED[id]) return 0
  const drift = id === 'RSI' || id === 'NUM' || id === 'ULH' || id === 'AHB' ? 1 + 0.06 * (y - 2025) : id === 'MED' || id === 'DMM' ? 1 + 0.015 * (y - 2025) : 1
  return Math.max(0, base * drift)
}

function build(): MonthlyAirport[] {
  const out: MonthlyAirport[] = []
  for (let y = 2019; y <= 2027; y++) {
    const weights = AIRPORTS.map((a) => shareWeight(a.id, a.pax2025M, y))
    const wSum = weights.reduce((s, w) => s + w, 0)
    const cargoW = AIRPORTS.map((a) => (OPENED[a.id] && y < OPENED[a.id] ? 0 : a.cargo2025Kt))
    const cSum = cargoW.reduce((s, w) => s + w, 0)
    AIRPORTS.forEach((a, i) => {
      const yearPax = (NATIONAL_PAX_M[y] * 1e6 * weights[i]) / wSum
      const yearCargo = (NATIONAL_CARGO_MT[y] * 1e6 * cargoW[i]) / cSum
      const seasons = Array.from({ length: 12 }, (_, m) => airportSeason(a.id, y, m))
      const covid = Array.from({ length: 12 }, (_, m) => covidFactor(y, m))
      // Normalise the pre-pandemic shape so a year's months add up to the anchor total.
      const norm = seasons.reduce((s, v, m) => s + v * covid[m], 0)
      const r = rng(hash(`${a.id}-${y}`))
      for (let m = 0; m < 12; m++) {
        const key = monthKey(y, m)
        if (key > LAST_ACTUAL_MONTH) break
        const noise = 1 + 0.018 * gauss(r)
        const pax = Math.round((yearPax * seasons[m] * covid[m] * noise) / norm)
        const intlBoost = 1 + 0.5 * hajjShare(y, m) * (HAJJ_WEIGHT[a.id] ? 1 : 0) + 0.25 * ramadanShare(y, m) * (UMRAH_WEIGHT[a.id] ? 1 : 0)
        const intlCovid = y === 2020 && m > 2 ? 0.3 : y === 2021 ? 0.6 : 1
        const intlPax = Math.round(pax * Math.min(0.92, a.intlShare * intlBoost * intlCovid))
        const cargoSeason = 1 + (m === 10 || m === 11 ? 0.08 : 0) + hajjShare(y, m) * (a.id === 'JED' ? 0.25 : 0)
        const cargoTonnes = Math.round(((yearCargo / 12) * cargoSeason * (y === 2020 && m > 2 ? 0.85 : 1) * (1 + 0.025 * gauss(r))) / 1)
        out.push({ airportId: a.id, month: key, pax, intlPax, movements: Math.round(pax / PAX_PER_MOVE[a.category]), cargoTonnes })
      }
    })
  }
  // Scale complete years so national totals equal their anchors exactly (noise stays within each year).
  for (let y = 2019; y <= 2026; y++) {
    const rows = out.filter((r) => r.month.startsWith(`${y}-`))
    const pax = rows.reduce((s, r) => s + r.pax, 0)
    const cargo = rows.reduce((s, r) => s + r.cargoTonnes, 0)
    const kp = (NATIONAL_PAX_M[y] * 1e6) / pax
    const kc = (NATIONAL_CARGO_MT[y] * 1e6) / cargo
    for (const r of rows) {
      r.pax = Math.round(r.pax * kp)
      r.intlPax = Math.round(r.intlPax * kp)
      r.movements = Math.round(r.movements * kp)
      r.cargoTonnes = Math.round(r.cargoTonnes * kc)
    }
  }
  return out
}

export const MONTHLY: MonthlyAirport[] = build()

/** National monthly series. */
export function nationalMonthly(): { month: string; pax: number; intlPax: number; cargoTonnes: number; movements: number }[] {
  const by = new Map<string, { month: string; pax: number; intlPax: number; cargoTonnes: number; movements: number }>()
  for (const r of MONTHLY) {
    const cur = by.get(r.month) ?? { month: r.month, pax: 0, intlPax: 0, cargoTonnes: 0, movements: 0 }
    cur.pax += r.pax
    cur.intlPax += r.intlPax
    cur.cargoTonnes += r.cargoTonnes
    cur.movements += r.movements
    by.set(r.month, cur)
  }
  return [...by.values()].sort((a, b) => a.month.localeCompare(b.month))
}

/** Annual totals for an airport (or the nation when omitted), complete years only. */
export function annualPax(airportId?: string) {
  const out: Record<number, number> = {}
  for (const r of MONTHLY) {
    if (airportId && r.airportId !== airportId) continue
    const y = Number(r.month.slice(0, 4))
    out[y] = (out[y] ?? 0) + r.pax
  }
  delete out[2027]
  return out
}

export function annualCargo(airportId?: string) {
  const out: Record<number, number> = {}
  for (const r of MONTHLY) {
    if (airportId && r.airportId !== airportId) continue
    const y = Number(r.month.slice(0, 4))
    out[y] = (out[y] ?? 0) + r.cargoTonnes
  }
  delete out[2027]
  return out
}
