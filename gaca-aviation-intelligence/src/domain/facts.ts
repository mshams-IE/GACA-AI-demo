import { airportById, PUBLISHED, SIM_TODAY } from '../data/aviation/master'
import { opsOn } from '../data/aviation/operations'
import { EXPERIENCE, journeyIndex, terminalScore } from '../data/aviation/experience'
import { cargoProjection, nationalCapacity, nationalProjection } from './models/forecast'
import { HAJJ_DATES, meetsStandards, NOW_HOUR, optimize, runScenario, type ScenarioId } from './models/hajjModel'
import { conventionalRanking, riskBand, riskRanking } from './models/risk'

/**
 * Every figure the presenter, the command wall and the KPI tiles say out loud, computed once from the synthetic
 * data and the models. Narration never types a number.
 */
export interface StoryFacts {
  today: string
  /** Conventional report (today's delays). */
  reportTop: { airportId: string; delayed: number; otp: number }
  jedToday: { delayed: number; otp: number; util: number }
  nationalToday: { flights: number; delayed: number; pax: number }
  /** AI view. */
  riskTop: { airportId: string; score: number }
  elevatedAirports: number
  breachInHours: number
  breachDate: string
  breachHourLocal: number
  peakUtil: number
  peakDate: string
  peakGap: number
  scenarios: Record<ScenarioId, { maxWaitMin: number; maxOnwardWaitMin: number; paxAffected: number; costSarM: number; meets: boolean }>
  optimizedEvaluated: number
  /** Vision 2030. */
  projected2030M: number
  target2030M: number
  capacity2030M: number
  cargo2030Mt: number
  cargoTargetMt: number
  /** Passenger experience. */
  pxGap: { airportId: string; terminal: number; journey: number }
}

let cache: StoryFacts | undefined

export function storyFacts(): StoryFacts {
  if (cache) return cache
  const ops = opsOn(SIM_TODAY)
  const conv = conventionalRanking()[0]
  const risk = riskRanking()
  const jed = ops.find((o) => o.airportId === 'JED')!
  const none = runScenario('none')
  const breachH = none.firstBreachInHours ?? 0
  const abs = NOW_HOUR + breachH
  const ids: ScenarioId[] = ['none', 'airport', 'rail', 'coordinated', 'optimized']
  const scenarios = Object.fromEntries(
    ids.map((id) => {
      const r = runScenario(id)
      return [id, { maxWaitMin: r.maxWaitMin, maxOnwardWaitMin: r.maxOnwardWaitMin, paxAffected: r.paxAffected, costSarM: r.costSarM, meets: meetsStandards(r) }]
    }),
  ) as StoryFacts['scenarios']
  const proj = nationalProjection()
  const cap = nationalCapacity().find((y) => y.year === 2030)!
  const cargo = cargoProjection()
  const gap = [...EXPERIENCE].sort((a, b) => terminalScore(b) - journeyIndex(b) - (terminalScore(a) - journeyIndex(a)))[0]
  cache = {
    today: SIM_TODAY,
    reportTop: { airportId: conv.airportId, delayed: conv.todayDelayed, otp: conv.todayOtp },
    jedToday: { delayed: jed.delayedDepartures, otp: jed.otp, util: jed.pax / jed.capacity },
    nationalToday: { flights: ops.reduce((s, o) => s + o.scheduledFlights, 0), delayed: ops.reduce((s, o) => s + o.delayedDepartures, 0), pax: ops.reduce((s, o) => s + o.pax, 0) },
    riskTop: { airportId: risk[0].airportId, score: risk[0].score },
    elevatedAirports: risk.filter((r) => riskBand(r.score) === 'critical' || riskBand(r.score) === 'high').length,
    breachInHours: breachH,
    breachDate: HAJJ_DATES[Math.floor(abs / 24)],
    breachHourLocal: abs % 24,
    peakUtil: none.peakUtilisation,
    peakDate: HAJJ_DATES[none.peakDay],
    peakGap: none.peakGap,
    scenarios,
    optimizedEvaluated: optimize().evaluated,
    projected2030M: proj.p50_2030 / 1e6,
    target2030M: PUBLISHED.targets2030.passengersM,
    capacity2030M: cap.capacity / 1e6,
    cargo2030Mt: cargo.p50_2030 / 1e6,
    cargoTargetMt: PUBLISHED.targets2030.cargoMt,
    pxGap: { airportId: gap.airportId, terminal: terminalScore(gap), journey: journeyIndex(gap) },
  }
  return cache
}

export const cityOf = (id: string) => airportById(id)!.city
