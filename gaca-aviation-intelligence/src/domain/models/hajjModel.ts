import { MAINTENANCE, SIM_TODAY } from '../../data/aviation/master'
import type { Bilingual, OrgId } from '../types'

/**
 * Operation Seamless Hajj: an hourly model of the Jeddah arrival system for the nine days from the simulated now
 * (2–10 May 2027). It links five organisations' data through shared keys (airport JED, station HHR-KAIA, date, hour):
 *
 *  airports  scheduled seats and load factors  -> passenger demand per hour
 *  matarat   maintenance windows                -> declared processing capacity per day
 *  sal       cargo tonnes per hour              -> shared ground-handling (GSE) pool load
 *  sar       Haramain seats at the airport stn  -> onward rail capacity
 *  motls     Hajj bus departures                -> onward road capacity
 *
 * Processing is a fluid queue: passengers above the hour's processing capacity carry into the next hour. Waiting for
 * onward transport spills back into the arrivals hall and slows processing, and a saturated GSE pool slows baggage
 * delivery. These couplings are why the risk is invisible to any one organisation's own report. Every coefficient is
 * an illustrative planning assumption, stated in ASSUMPTIONS below.
 */

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export const HORIZON_DAYS = 9
export const HOURS = HORIZON_DAYS * 24
/** The simulated now is 10:00 AST on day 0. */
export const NOW_HOUR = 10
/** Planning threshold for passenger processing wait (minutes). Illustrative, not a published GACA standard. */
export const WAIT_STANDARD_MIN = 60
/** Onward-transport waiting threshold (minutes). */
export const ONWARD_STANDARD_MIN = 60

const addDays = (iso: string, d: number) => new Date(Date.parse(`${iso}T00:00:00Z`) + d * 86_400_000).toISOString().slice(0, 10)
export const HAJJ_DATES = Array.from({ length: HORIZON_DAYS }, (_, d) => addDays(SIM_TODAY, d))

/** Scheduled demand at Jeddah (arrivals + departures, median forecast from seats × load factor). */
export const BASE_DEMAND = [141_000, 146_000, 149_500, 163_000, 176_500, 185_000, 181_000, 172_000, 160_000]
/** Share of the day's passengers that are arrivals (pilgrim arrival phase). */
const ARRIVAL_SHARE = [0.6, 0.61, 0.62, 0.63, 0.64, 0.64, 0.63, 0.62, 0.6]
/** Declared Hajj-season processing capacity before maintenance (passengers a day). */
export const NOMINAL_CAPACITY = 162_000
/** SAL cargo at Jeddah, tonnes a day (Zamzam, catering, pre-shipped pilgrim baggage included). */
export const BASE_CARGO_T = [1_180, 1_230, 1_290, 1_360, 1_430, 1_500, 1_480, 1_420, 1_350]
export const CARGO_CAPACITY_T = 1_600
/** Haramain seats a day available for boarding at the KAIA airport station, and its service hours. */
export const BASE_RAIL_SEATS = 14_200
const RAIL_HOURS = [5, 24]
/** Hajj bus departures a day from the Jeddah airport forecourt, and seats per bus. */
export const BASE_BUS_DEPARTURES = 1_450
const BUS_SEATS = 45
const RAIL_SHARE = 0.16
/** Share of processing staff rostered flat across the day; the rest follows the filed schedule. */
const ROSTER_FLAT = 0.25
/** Share of bus dispatch flat across the day; the rest follows arrivals. */
const BUS_FLAT = 0.3
/** Hours of processing the terminal can hold in queues before aircraft are held at stands. */
const MAX_QUEUE_H = 2
/** Share of held demand retimed or rebooked each hour. */
const HOLD_RELEASE = 0.25
/** Share of the bus queue that leaves by other means each hour. */
const BUS_LEAK = 0.08
const BUS_SHARE = 0.66
/** Spare arrival capacity a day at Madinah, Taif and Yanbu combined, for redistributed flights. */
const ALT_HEADROOM = [6_900, 6_600, 6_200, 5_600, 5_000, 4_600, 4_800, 5_300, 6_000]

/** Arrivals by hour (pilgrim charters bank overnight and late morning). */
const ARR_PROFILE = norm([3, 4, 6.5, 7.5, 7.2, 6, 4, 3.5, 4.8, 6, 6.6, 6.2, 5, 3.6, 2.8, 2.6, 2.6, 3, 3.4, 3.4, 3, 2.6, 2.2, 2.4])
const DEP_PROFILE = norm([2.6, 2.2, 2.2, 3, 4, 4.8, 5.4, 5.6, 5.4, 5, 4.6, 4.4, 4.4, 4.4, 4.6, 4.8, 5, 5, 4.8, 4.4, 4, 3.6, 3.2, 2.8])
/** SAL cargo handling by hour: daytime-weighted; the night-shift option moves 35% of the day into 00–06. */
const CARGO_DAY = norm([2, 2, 2, 2, 2, 2.5, 3.5, 5.5, 6, 6.2, 6.2, 6, 5.8, 5.8, 5.8, 5.8, 5.8, 5.5, 5, 4, 3.5, 3, 2.5, 2])
const CARGO_NIGHT = norm(CARGO_DAY.map((v, h) => (h < 6 ? v + 0.35 / 6 : v * (1 - 0.35 / 0.86))))

function norm(xs: number[]) {
  const s = xs.reduce((a, b) => a + b, 0)
  return xs.map((x) => x / s)
}

export interface HajjLevers {
  /** Extra Haramain seats at the airport station (%). */
  railPct: number
  /** Extra processing capacity from counters and officers (%). */
  staffingPct: number
  /** Move deferrable Jeddah maintenance to after the departures peak. */
  deferMaintenance: boolean
  /** Share of Jeddah arrivals offered to Madinah, Taif and Yanbu (%), capped by their headroom. */
  redistributePct: number
  /** Peak flattening by retiming arrivals within the day (%). */
  smoothingPct: number
  /** Move non-urgent SAL handling to 00–06. */
  cargoNightShift: boolean
  /** Additional Hajj bus departures a day. */
  extraBuses: number
  /** What-if change to demand (%). */
  demandShockPct: number
}

export const NO_LEVERS: HajjLevers = { railPct: 0, staffingPct: 0, deferMaintenance: false, redistributePct: 0, smoothingPct: 0, cargoNightShift: false, extraBuses: 0, demandShockPct: 0 }

export type LeverKey = Exclude<keyof HajjLevers, 'demandShockPct'>

/** Each lever's owner, feasible range, lead time (days before it takes effect) and illustrative cost. */
export const LEVERS: Record<LeverKey, { owner: OrgId; label: Bilingual; max: number; step: number; unit: string; leadDays: number; cost: (v: number) => number; constraint: Bilingual }> = {
  railPct: { owner: 'sar', label: L('Additional Haramain capacity', 'طاقة إضافية لقطار الحرمين'), max: 25, step: 5, unit: '%', leadDays: 2, cost: (v) => v * 0.12, constraint: L('Rolling stock and crew limit extra services to about 25%; timetable changes need 48 h.', 'تحد عربات القطار وأطقمه الزيادة بنحو 25%؛ يحتاج تعديل الجدول 48 ساعة.') },
  staffingPct: { owner: 'airports', label: L('Processing staff and counters', 'موظفو وكاونترات المعالجة'), max: 20, step: 5, unit: '%', leadDays: 1, cost: (v) => v * 0.35, constraint: L('Officer rosters can add up to 20% within 24 h.', 'يمكن زيادة مناوبات الموظفين حتى 20% خلال 24 ساعة.') },
  deferMaintenance: { owner: 'matarat', label: L('Defer e-gate and baggage works', 'تأجيل أعمال البوابات الإلكترونية والأمتعة'), max: 1, step: 1, unit: '', leadDays: 0, cost: (v) => v * 1.8, constraint: L('Only deferrable works; contractor remobilisation cost.', 'الأعمال القابلة للتأجيل فقط؛ مع تكلفة إعادة تعبئة المقاول.') },
  redistributePct: { owner: 'gaca', label: L('Redistribute eligible arrivals', 'إعادة توزيع الرحلات المؤهلة'), max: 10, step: 1, unit: '%', leadDays: 2, cost: (v) => v * 0.4, constraint: L('Madinah, Taif and Yanbu have limited spare capacity; carriers must agree.', 'الطاقة الفائضة في المدينة والطائف وينبع محدودة؛ ويتطلب موافقة الناقلين.') },
  smoothingPct: { owner: 'gaca', label: L('Smooth arrival banks (slot retiming)', 'توزيع موجات الوصول (إعادة جدولة الفتحات)'), max: 30, step: 5, unit: '%', leadDays: 3, cost: (v) => v * 0.05, constraint: L('Foreign charter slots need about 72 h notice.', 'تحتاج فتحات الرحلات المستأجرة الأجنبية إشعاراً بنحو 72 ساعة.') },
  cargoNightShift: { owner: 'sal', label: L('Shift non-urgent cargo to night', 'نقل الشحن غير العاجل إلى الليل'), max: 1, step: 1, unit: '', leadDays: 1, cost: (v) => v * 2.4, constraint: L('Perishables and Zamzam stay on day shifts.', 'تبقى المواد سريعة التلف وماء زمزم في النوبات النهارية.') },
  extraBuses: { owner: 'motls', label: L('Additional Hajj buses', 'حافلات حج إضافية'), max: 1200, step: 100, unit: '/day', leadDays: 1, cost: (v) => (v / 100) * 0.6, constraint: L('Fleet and licensed drivers cap additions at about 1,200 departures a day.', 'يحد الأسطول والسائقون المرخصون الزيادة بنحو 1,200 رحلة يومياً.') },
}

export const ASSUMPTIONS: Bilingual[] = [
  L('Demand = scheduled seats × forecast load factor; arrivals are 60–64% of the day in the arrival phase.', 'الطلب = المقاعد المجدولة × معامل الإشغال المتوقع؛ القادمون 60–64% من اليوم في مرحلة الوصول.'),
  L('Processing staff are rostered to the planned schedule (35% flat, 65% following the demand profile).', 'جدولة موظفي المعالجة وفق الجدول المخطط (35% ثابتة و65% تتبع منحنى الطلب).'),
  L('16% of arriving passengers take the Haramain train from the airport station, 66% take Hajj buses.', '16% من القادمين يستقلون قطار الحرمين من محطة المطار و66% حافلات الحج.'),
  L('More than 3,000 people waiting for onward transport start to slow processing (up to 10%).', 'أكثر من 3,000 شخص بانتظار النقل يبطئ المعالجة (حتى 10%).'),
  L('Above 92% use of the shared ground-handling pool, baggage delivery slows processing (up to 8%).', 'فوق 92% من استخدام معدات المناولة المشتركة يتباطأ تسليم الأمتعة والمعالجة (حتى 8%).'),
  L('Wait threshold: 60 minutes for processing and for onward transport (planning thresholds, not regulations).', 'حد الانتظار: 60 دقيقة للمعالجة وللنقل اللاحق (حدود تخطيطية وليست أنظمة).'),
]

export interface HourState {
  /** Hours since 00:00 on day 0. */
  h: number
  day: number
  demand: number
  capacity: number
  processed: number
  backlog: number
  /** Passengers held on aircraft at stands or on delayed departures because the terminal queue is full. */
  held: number
  waitMin: number
  railDemand: number
  railSeats: number
  busDemand: number
  busSeats: number
  onwardBacklog: number
  onwardWaitMin: number
  gseUtil: number
  cargoT: number
  pxi: number
}

export interface DayResult {
  day: number
  date: string
  demand: number
  arrivals: number
  /** Declared capacity after maintenance and the processing levers. */
  capacity: number
  utilisation: number
  peakWaitMin: number
  hoursOverStandard: number
  /** Passengers processed in hours above the wait threshold. */
  paxAffected: number
  railDemand: number
  railSeats: number
  busDemand: number
  busSeats: number
  peakOnwardWaitMin: number
  cargoT: number
  cargoUtil: number
  peakGseUtil: number
  pxi: number
  maintenanceLoss: number
}

export interface SimResult {
  levers: HajjLevers
  hours: HourState[]
  days: DayResult[]
  /** Hours from now to the first hour above the processing wait threshold; undefined if none. */
  firstBreachInHours?: number
  firstBreachHour?: number
  peakUtilisation: number
  peakDay: number
  /** Demand minus capacity on the peak day (passengers a day). */
  peakGap: number
  maxWaitMin: number
  /** Most passengers held on aircraft or delayed departures at one time. */
  peakHeld: number
  /** Passengers whose flights were retimed or rebooked because the terminal could not absorb them. */
  displaced: number
  hoursOverStandard: number
  paxAffected: number
  maxOnwardWaitMin: number
  minPxi: number
  costSarM: number
  redistributed: number
  stakeholders: OrgId[]
  warnings: Bilingual[]
}

const pos = (x: number) => (x > 0 ? x : 0)

function maintenanceLoss(date: string, defer: boolean) {
  return MAINTENANCE.filter((m) => m.airportId === 'JED' && m.fromDate <= date && date <= m.toDate && !(defer && m.deferrable)).reduce((s, m) => s + m.capacityLoss, 0)
}

/** Lever value in force on a day, given its lead time. */
const active = (key: LeverKey, day: number, v: number) => (day >= LEVERS[key].leadDays ? v : 0)

export function simulate(lv: HajjLevers = NO_LEVERS, demandScale = 1): SimResult {
  const hours: HourState[] = []
  const days: DayResult[] = []
  const warnings: Bilingual[] = []
  const railPct = Math.min(lv.railPct, LEVERS.railPct.max)
  if (lv.railPct > LEVERS.railPct.max) warnings.push(L(`Rail capacity is capped at +${LEVERS.railPct.max}% by rolling stock.`, `تم تقييد طاقة القطار عند +${LEVERS.railPct.max}% بسبب عربات القطار.`))
  const buses = Math.min(lv.extraBuses, LEVERS.extraBuses.max)
  let backlog = 0
  let held = 0
  let displaced = 0
  let peakHeld = 0
  let railQ = 0
  let busQ = 0
  let redistributed = 0
  // GSE pool sized so baseline use peaks near saturation at the busiest hour.
  const GSE_POOL = 1.12
  for (let d = 0; d < HORIZON_DAYS; d++) {
    const date = HAJJ_DATES[d]
    const shock = 1 + lv.demandShockPct / 100
    let demandDay = BASE_DEMAND[d] * demandScale * shock
    let arrivalsDay = demandDay * ARRIVAL_SHARE[d]
    const want = (arrivalsDay * active('redistributePct', d, lv.redistributePct)) / 100
    const moved = Math.min(want, ALT_HEADROOM[d])
    if (want > moved + 1 && d === 5) warnings.push(L('Redistribution is limited by spare capacity at Madinah, Taif and Yanbu.', 'إعادة التوزيع محدودة بالطاقة الفائضة في المدينة والطائف وينبع.'))
    redistributed += moved
    arrivalsDay -= moved
    demandDay -= moved
    const departuresDay = demandDay - arrivalsDay
    const loss = maintenanceLoss(date, lv.deferMaintenance && d >= LEVERS.deferMaintenance.leadDays)
    const staffing = 1 + active('staffingPct', d, lv.staffingPct) / 100
    const declared = (NOMINAL_CAPACITY - loss) * staffing
    const s = active('smoothingPct', d, lv.smoothingPct) / 100
    const arrP = ARR_PROFILE.map((p) => (1 - s) * p + s / 24)
    const cargoP = active('cargoNightShift', d, lv.cargoNightShift ? 1 : 0) ? CARGO_NIGHT : CARGO_DAY
    const cargoDay = BASE_CARGO_T[d] * (1 + (shock - 1) * 0.6)
    const railDay = BASE_RAIL_SEATS * (1 + active('railPct', d, railPct) / 100)
    const busDay = (BASE_BUS_DEPARTURES + active('extraBuses', d, buses)) * BUS_SEATS
    let dayAffected = 0
    let dayOver = 0
    let peakWait = 0
    let peakOnward = 0
    let peakGse = 0
    let pxiW = 0
    for (let hh = 0; hh < 24; hh++) {
      const demand = arrivalsDay * arrP[hh] + departuresDay * DEP_PROFILE[hh]
      const share = demand > 0 ? (arrivalsDay * arrP[hh]) / demand : 0
      const plannedShare = (demandDay * ARRIVAL_SHARE[d] * ARR_PROFILE[hh] + departuresDay * DEP_PROFILE[hh]) / demandDay
      // Rosters follow the airline schedule as filed; retimed banks therefore land in flatter staffing.
      const rosterShare = ROSTER_FLAT / 24 + (1 - ROSTER_FLAT) * ((1 - s) * plannedShare + s / 24)
      const cargoT = cargoDay * cargoP[hh]
      const gseUtil = ((demand / (NOMINAL_CAPACITY / 24)) * 0.62 + (cargoT / (CARGO_CAPACITY_T / 24)) * 0.38) / (GSE_POOL * 1.22)
      const gsePenalty = Math.min(0.08, pos(gseUtil - 0.92) * 0.6)
      const spill = Math.min(0.1, (pos(railQ + busQ - 3_000) / 9_000) * 0.1)
      const capacity = declared * rosterShare * (1 - gsePenalty - spill)
      // The terminal holds at most MAX_QUEUE_H hours of processing; beyond that, arriving aircraft are held at
      // stands and departures are delayed, and those passengers join the queue as room frees up.
      const room = Math.max(0, MAX_QUEUE_H * capacity - backlog)
      const admitted = Math.min(room, held + demand)
      held = held + demand - admitted
      // Airlines retime or rebook part of the held demand each hour rather than queue it indefinitely.
      displaced += held * HOLD_RELEASE
      held *= 1 - HOLD_RELEASE
      const queue = backlog + admitted
      const processed = Math.min(queue, capacity)
      backlog = queue - processed
      const waitMin = 12 + (60 * (backlog + held)) / Math.max(1, capacity)
      // Onward transport for the arrivals actually processed this hour.
      const arrOut = processed * share
      const railOpen = hh >= RAIL_HOURS[0] && hh < RAIL_HOURS[1]
      const railSeats = railOpen ? railDay / (RAIL_HOURS[1] - RAIL_HOURS[0]) : 0
      const busSeats = busDay * (BUS_FLAT / 24 + (1 - BUS_FLAT) * arrP[hh])
      // When the railway is closed overnight, rail passengers take the buses instead.
      const railDemand = railOpen ? arrOut * RAIL_SHARE : 0
      const busDemand = arrOut * BUS_SHARE + (railOpen ? 0 : arrOut * RAIL_SHARE)
      if (!railOpen && railQ > 0) {
        busQ += railQ
        railQ = 0
      }
      railQ = railOpen ? pos(railQ + railDemand - railSeats) : 0
      // Some passengers waiting for a bus switch to taxis or private cars each hour.
      busQ = pos(busQ + busDemand - busSeats) * (1 - BUS_LEAK)
      const onwardWaitMin = 10 + Math.max(railSeats > 0 ? (60 * railQ) / railSeats : 0, (60 * busQ) / busSeats)
      const pxi = Math.max(30, Math.min(94, 91 - 0.32 * pos(waitMin - 15) - 0.22 * pos(Math.min(onwardWaitMin, 240) - 20)))
      peakHeld = Math.max(peakHeld, held)
      hours.push({ h: d * 24 + hh, day: d, demand, capacity, processed, backlog, held, waitMin, railDemand, railSeats, busDemand, busSeats, onwardBacklog: railQ + busQ, onwardWaitMin, gseUtil, cargoT, pxi })
      if (waitMin > WAIT_STANDARD_MIN) {
        dayOver += 1
        dayAffected += processed
      }
      peakWait = Math.max(peakWait, waitMin)
      peakOnward = Math.max(peakOnward, onwardWaitMin)
      peakGse = Math.max(peakGse, gseUtil)
      pxiW += pxi * demand
    }
    days.push({
      day: d,
      date,
      demand: Math.round(demandDay),
      arrivals: Math.round(arrivalsDay),
      capacity: Math.round(declared),
      utilisation: demandDay / declared,
      peakWaitMin: Math.round(peakWait),
      hoursOverStandard: dayOver,
      paxAffected: Math.round(dayAffected),
      railDemand: Math.round(arrivalsDay * RAIL_SHARE),
      railSeats: Math.round(railDay),
      busDemand: Math.round(arrivalsDay * BUS_SHARE),
      busSeats: Math.round(busDay),
      peakOnwardWaitMin: Math.round(peakOnward),
      cargoT: Math.round(cargoDay),
      cargoUtil: cargoDay / CARGO_CAPACITY_T,
      peakGseUtil: peakGse,
      pxi: Math.round(pxiW / demandDay),
      maintenanceLoss: loss,
    })
  }
  const future = hours.filter((x) => x.h >= NOW_HOUR)
  const breach = future.find((x) => x.waitMin > WAIT_STANDARD_MIN)
  const peak = days.reduce((a, b) => (b.utilisation > a.utilisation ? b : a))
  const keys = Object.keys(LEVERS) as LeverKey[]
  const val = (k: LeverKey) => (typeof lv[k] === 'boolean' ? (lv[k] ? 1 : 0) : Math.min(Number(lv[k]), LEVERS[k].max))
  const costSarM = keys.reduce((s, k) => s + LEVERS[k].cost(val(k)), 0)
  const stakeholders = [...new Set<OrgId>(['gaca', ...keys.filter((k) => val(k) > 0).map((k) => LEVERS[k].owner)])]
  return {
    levers: lv,
    hours,
    days,
    firstBreachInHours: breach ? breach.h - NOW_HOUR : undefined,
    firstBreachHour: breach?.h,
    peakUtilisation: peak.utilisation,
    peakDay: peak.day,
    peakGap: Math.round(peak.demand - peak.capacity),
    maxWaitMin: Math.round(Math.max(...future.map((x) => x.waitMin))),
    peakHeld: Math.round(peakHeld),
    displaced: Math.round(displaced),
    hoursOverStandard: days.reduce((s, x) => s + x.hoursOverStandard, 0),
    paxAffected: days.reduce((s, x) => s + x.paxAffected, 0),
    maxOnwardWaitMin: Math.round(Math.max(...future.map((x) => Math.min(x.onwardWaitMin, 600)))),
    minPxi: Math.min(...days.map((x) => x.pxi)),
    costSarM: Math.round(costSarM * 10) / 10,
    redistributed: Math.round(redistributed),
    stakeholders,
    warnings,
  }
}

/* ------------------------------------------------------------------ */
/* Scenarios                                                           */
/* ------------------------------------------------------------------ */

export type ScenarioId = 'none' | 'airport' | 'rail' | 'coordinated' | 'optimized'

export const SCENARIO_LABEL: Record<ScenarioId, Bilingual> = {
  none: L('No intervention', 'دون تدخل'),
  airport: L('Airport-only', 'المطار فقط'),
  rail: L('Rail-only', 'القطار فقط'),
  coordinated: L('Cross-entity coordinated', 'تنسيق بين الجهات'),
  optimized: L('AI-optimised package', 'الحزمة المحسّنة بالذكاء الاصطناعي'),
}

export const SCENARIO_LEVERS: Record<Exclude<ScenarioId, 'optimized'>, HajjLevers> = {
  none: NO_LEVERS,
  airport: { ...NO_LEVERS, staffingPct: 15, smoothingPct: 15 },
  rail: { ...NO_LEVERS, railPct: 20 },
  coordinated: { ...NO_LEVERS, railPct: 20, staffingPct: 15, deferMaintenance: true, extraBuses: 600, cargoNightShift: true },
}

/** Does a result meet every planning threshold? */
export const meetsStandards = (r: SimResult) => r.maxWaitMin <= WAIT_STANDARD_MIN && r.maxOnwardWaitMin <= ONWARD_STANDARD_MIN

let optimizedCache: { levers: HajjLevers; result: SimResult; evaluated: number } | undefined

/**
 * Exhaustive search over feasible lever combinations: the cheapest package that keeps both waits within their
 * thresholds; if none does, the package with the fewest passengers affected. Deterministic and explainable.
 */
export function optimize(): { levers: HajjLevers; result: SimResult; evaluated: number } {
  if (optimizedCache) return optimizedCache
  let best: SimResult | undefined
  let evaluated = 0
  for (const railPct of [0, 10, 15, 20, 25])
    for (const staffingPct of [0, 5, 10, 15, 20])
      for (const deferMaintenance of [false, true])
        for (const redistributePct of [0, 3, 6])
          for (const smoothingPct of [0, 10, 20, 30])
            for (const cargoNightShift of [false, true])
              for (const extraBuses of [0, 300, 600, 900, 1200]) {
                const r = simulate({ railPct, staffingPct, deferMaintenance, redistributePct, smoothingPct, cargoNightShift, extraBuses, demandShockPct: 0 })
                evaluated++
                if (!best) best = r
                const ok = meetsStandards(r)
                const bestOk = meetsStandards(best)
                if (ok && (!bestOk || r.costSarM < best.costSarM - 1e-9 || (Math.abs(r.costSarM - best.costSarM) < 1e-9 && r.paxAffected < best.paxAffected))) best = r
                else if (!ok && !bestOk && r.paxAffected + r.maxOnwardWaitMin * 50 < best.paxAffected + best.maxOnwardWaitMin * 50) best = r
              }
  optimizedCache = { levers: best!.levers, result: best!, evaluated }
  return optimizedCache
}

export function scenarioLevers(id: ScenarioId): HajjLevers {
  return id === 'optimized' ? optimize().levers : SCENARIO_LEVERS[id]
}

export const runScenario = (id: ScenarioId) => (id === 'optimized' ? optimize().result : simulate(SCENARIO_LEVERS[id]))

/** P10–P90 demand band widens with the horizon: ±(3% + 1.2% a day). */
export function uncertainty() {
  const lo = simulate(NO_LEVERS, 0.955)
  const hi = simulate(NO_LEVERS, 1.045)
  const band = HAJJ_DATES.map((_, d) => {
    const w = 0.03 + 0.012 * d
    return { lo: Math.round(BASE_DEMAND[d] * (1 - w)), hi: Math.round(BASE_DEMAND[d] * (1 + w)) }
  })
  return { band, breachEarliest: hi.firstBreachInHours, breachLatest: lo.firstBreachInHours, peakUtilLo: lo.peakUtilisation, peakUtilHi: hi.peakUtilisation }
}
