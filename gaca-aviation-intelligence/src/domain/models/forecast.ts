import { hajjShare, ramadanShare } from '../../data/aviation/calendar'
import { AIRPORTS, PROJECTS, PUBLISHED } from '../../data/aviation/master'
import { annualCargo, annualPax, MONTHLY, monthKey, nationalMonthly } from '../../data/aviation/monthly'

/**
 * Demand forecasting. A log-linear regression with month-of-year effects and Hajj and Ramadan regressors,
 * fitted by ordinary least squares on the post-pandemic monthly series. It is deliberately simple: the seasonal
 * drivers are known and explainable, and the backtest shows how well it does on months it did not see.
 */

/** Solve the normal equations (XᵀX)β = Xᵀy by Gaussian elimination with partial pivoting. */
export function ols(X: number[][], y: number[]): number[] {
  const k = X[0].length
  const A = Array.from({ length: k }, () => new Array(k + 1).fill(0))
  for (let r = 0; r < X.length; r++)
    for (let i = 0; i < k; i++) {
      A[i][k] += X[r][i] * y[r]
      for (let j = 0; j < k; j++) A[i][j] += X[r][i] * X[r][j]
    }
  for (let i = 0; i < k; i++) A[i][i] += 1e-9
  for (let c = 0; c < k; c++) {
    let p = c
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r
    ;[A[c], A[p]] = [A[p], A[c]]
    for (let r = 0; r < k; r++) {
      if (r === c) continue
      const f = A[r][c] / A[c][c]
      for (let j = c; j <= k; j++) A[r][j] -= f * A[c][j]
    }
  }
  return A.map((row, i) => row[k] / row[i])
}

const T0 = 2023 * 12
const features = (y: number, m0: number) => {
  const dummies = Array.from({ length: 11 }, (_, i) => (m0 === i + 1 ? 1 : 0))
  return [1, (y * 12 + m0 - T0) / 12, ...dummies, hajjShare(y, m0), ramadanShare(y, m0)]
}
export const FEATURE_NAMES = ['intercept', 'trend (per year)', ...Array.from({ length: 11 }, (_, i) => `month ${i + 2}`), 'Hajj season share', 'Ramadan share']

export interface MonthlyFit {
  beta: number[]
  residualSd: number
  trainFrom: string
  trainTo: string
  /** Annual growth implied by the trend coefficient. */
  annualGrowth: number
}

function fit(series: { month: string; value: number }[], from: string, to: string): MonthlyFit {
  const rows = series.filter((s) => s.month >= from && s.month <= to)
  const X = rows.map((r) => features(Number(r.month.slice(0, 4)), Number(r.month.slice(5)) - 1))
  const y = rows.map((r) => Math.log(r.value))
  const beta = ols(X, y)
  const res = rows.map((_, i) => y[i] - X[i].reduce((s, x, j) => s + x * beta[j], 0))
  const residualSd = Math.sqrt(res.reduce((s, e) => s + e * e, 0) / Math.max(1, rows.length - beta.length))
  return { beta, residualSd, trainFrom: from, trainTo: to, annualGrowth: Math.exp(beta[1]) - 1 }
}

const predict = (f: MonthlyFit, y: number, m0: number) => Math.exp(features(y, m0).reduce((s, x, j) => s + x * f.beta[j], 0))

export const TRAIN_FROM = '2023-01'

/** Backtest: train to the end of 2025, score January 2026 – April 2027. */
export function backtest() {
  const series = nationalMonthly().map((r) => ({ month: r.month, value: r.pax }))
  const f = fit(series, TRAIN_FROM, '2025-12')
  const test = series.filter((s) => s.month >= '2026-01')
  const errs = test.map((s) => Math.abs(predict(f, Number(s.month.slice(0, 4)), Number(s.month.slice(5)) - 1) / s.value - 1))
  return { mape: errs.reduce((a, b) => a + b, 0) / errs.length, months: test.length, fit: f }
}

export interface NationalProjection {
  fit: MonthlyFit
  mape: number
  /** Annual totals (passengers), actual to 2026, projected 2027–2030 with an 80% interval. */
  years: { year: number; actual?: number; p50?: number; p10?: number; p90?: number }[]
  p50_2030: number
  p10_2030: number
  p90_2030: number
  target2030: number
  /** Compound annual growth needed from 2026 to reach the target. */
  requiredCagr: number
  monthly: { month: string; actual?: number; p50?: number; p10?: number; p90?: number }[]
}

let projCache: NationalProjection | undefined

export function nationalProjection(): NationalProjection {
  if (projCache) return projCache
  const series = nationalMonthly().map((r) => ({ month: r.month, value: r.pax }))
  const last = series[series.length - 1].month
  const f = fit(series, TRAIN_FROM, last)
  const { mape } = backtest()
  const monthly: NationalProjection['monthly'] = series.filter((s) => s.month >= '2022-01').map((s) => ({ month: s.month, actual: s.value }))
  const lastY = Number(last.slice(0, 4))
  const lastM = Number(last.slice(5)) - 1
  const annual: Record<number, { p50: number; var: number }> = {}
  let h = 0
  for (let y = lastY; y <= 2030; y++)
    for (let m0 = y === lastY ? lastM + 1 : 0; m0 < 12; m0++) {
      h++
      const p50 = predict(f, y, m0)
      // Parameter drift widens the band with the horizon.
      const sd = f.residualSd * Math.sqrt(1 + h / 6)
      monthly.push({ month: monthKey(y, m0), p50, p10: p50 * Math.exp(-1.2816 * sd), p90: p50 * Math.exp(1.2816 * sd) })
      annual[y] = annual[y] ?? { p50: 0, var: 0 }
      annual[y].p50 += p50
      annual[y].var += (p50 * sd) ** 2
    }
  const actualYears = annualPax()
  const ytd2027 = series.filter((s) => s.month.startsWith('2027')).reduce((s, r) => s + r.value, 0)
  const years: NationalProjection['years'] = []
  for (let y = 2019; y <= 2030; y++) {
    if (actualYears[y] !== undefined) years.push({ year: y, actual: actualYears[y] })
    else {
      const a = annual[y]
      const p50 = a.p50 + (y === lastY ? ytd2027 : 0)
      // Monthly errors are correlated within a year; scale the summed sd up accordingly.
      const sd = Math.sqrt(a.var) * 2.2
      years.push({ year: y, p50, p10: p50 - 1.2816 * sd, p90: p50 + 1.2816 * sd })
    }
  }
  const y30 = years.find((y) => y.year === 2030)!
  const target = PUBLISHED.targets2030.passengersM * 1e6
  const base2026 = actualYears[2026]
  projCache = {
    fit: f,
    mape,
    years,
    p50_2030: y30.p50!,
    p10_2030: y30.p10!,
    p90_2030: y30.p90!,
    target2030: target,
    requiredCagr: (target / base2026) ** (1 / 4) - 1,
    monthly,
  }
  return projCache
}

/* ------------------------------------------------------------------ */
/* Airport capacity outlook                                            */
/* ------------------------------------------------------------------ */

export interface AirportOutlook {
  airportId: string
  pax2026: number
  growth: number
  capacity2026: number
  /** Capacity by year, including projects at their planned year (or accelerated). */
  capacityByYear: Record<number, number>
  demandByYear: Record<number, number>
  /** First year demand exceeds capacity; 2026 means already above; undefined if not before 2031. */
  breachYear?: number
  utilisation2026: number
  utilisation2030: number
}

/** Accelerate or delay projects (years, negative = earlier). */
export type ProjectShift = Record<string, number>

/**
 * Per-airport demand grows at its own fitted 2023–2026 rate, scaled so the national total follows the national
 * projection. Capacity steps up when each project lands.
 */
export function airportOutlook(shift: ProjectShift = {}): AirportOutlook[] {
  const nat = nationalProjection()
  const natByYear = Object.fromEntries(nat.years.map((y) => [y.year, y.actual ?? y.p50!]))
  const raw = AIRPORTS.map((a) => {
    const ap = annualPax(a.id)
    const g = ap[2023] > 0 ? (ap[2026] / ap[2023]) ** (1 / 3) - 1 : 0.08
    return { a, ap, g: Math.max(-0.02, Math.min(0.25, g)) }
  })
  const out: AirportOutlook[] = []
  const unscaled: Record<number, number> = {}
  for (const { ap, g } of raw) for (let y = 2027; y <= 2030; y++) unscaled[y] = (unscaled[y] ?? 0) + ap[2026] * (1 + g) ** (y - 2026)
  for (const { a, ap, g } of raw) {
    const demandByYear: Record<number, number> = { 2026: ap[2026] }
    const capacityByYear: Record<number, number> = {}
    for (let y = 2027; y <= 2030; y++) demandByYear[y] = ((ap[2026] * (1 + g) ** (y - 2026)) / unscaled[y]) * natByYear[y]
    for (let y = 2026; y <= 2030; y++) {
      const added = PROJECTS.filter((p) => p.airportId === a.id && p.status !== 'operational' && p.plannedYear + (shift[p.id] ?? 0) <= y).reduce((s, p) => s + p.addsCapacityM, 0)
      capacityByYear[y] = (a.capacityM + added) * 1e6
    }
    let breachYear: number | undefined
    for (let y = 2026; y <= 2030; y++)
      if (demandByYear[y] > capacityByYear[y]) {
        breachYear = y
        break
      }
    out.push({ airportId: a.id, pax2026: ap[2026], growth: g, capacity2026: capacityByYear[2026], capacityByYear, demandByYear, breachYear, utilisation2026: ap[2026] / capacityByYear[2026], utilisation2030: demandByYear[2030] / capacityByYear[2030] })
  }
  return out.sort((x, y) => y.pax2026 - x.pax2026)
}

/** National capacity and capacity-constrained passengers by year for a project schedule. */
export function nationalCapacity(shift: ProjectShift = {}) {
  const o = airportOutlook(shift)
  const years = [2026, 2027, 2028, 2029, 2030]
  return years.map((y) => {
    const capacity = o.reduce((s, a) => s + a.capacityByYear[y], 0)
    const demand = o.reduce((s, a) => s + a.demandByYear[y], 0)
    // Each airport can serve at most 125% of design capacity (extended hours, remote stands).
    const served = o.reduce((s, a) => s + Math.min(a.demandByYear[y], a.capacityByYear[y] * 1.25), 0)
    return { year: y, capacity, demand, served, spilled: demand - served }
  })
}

/* ------------------------------------------------------------------ */
/* Cargo                                                               */
/* ------------------------------------------------------------------ */

export function cargoProjection() {
  const series = nationalMonthly().map((r) => ({ month: r.month, value: r.cargoTonnes }))
  const f = fit(series, TRAIN_FROM, series[series.length - 1].month)
  const actual = annualCargo()
  const years: { year: number; actual?: number; p50?: number }[] = []
  for (let y = 2019; y <= 2030; y++) {
    if (actual[y] !== undefined) years.push({ year: y, actual: actual[y] })
    else {
      let s = 0
      for (let m0 = 0; m0 < 12; m0++) s += monthKey(y, m0) <= '2027-04' ? MONTHLY.filter((r) => r.month === monthKey(y, m0)).reduce((a, r) => a + r.cargoTonnes, 0) : predict(f, y, m0)
      years.push({ year: y, p50: s })
    }
  }
  const target = PUBLISHED.targets2030.cargoMt * 1e6
  return { years, growth: f.annualGrowth, p50_2030: years[years.length - 1].p50!, target2030: target, requiredCagr: (target / actual[2026]) ** (1 / 4) - 1 }
}
