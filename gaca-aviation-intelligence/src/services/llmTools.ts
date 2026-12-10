import { AIRPORTS, DATA_VERSION, MAINTENANCE, PROJECTS, SIM_NOW_UTC } from '../data/aviation/master'
import { OPERATORS } from '../data/aviation/regulatory'
import { NO_LEVERS, scenarioLevers, type HajjLevers, type ScenarioId } from '../domain/models/hajjModel'
import type { AgentStepId, RunScope } from '../domain/types'
import { answerLocally, type ExpertRequest } from './expert'
import {
  assessAirportPressure, assessCargo, assessMobility, assessReadiness, buildActionPlan, forecastRisk, getSituationContext, lookupKnowledge, studyInterventions, validatePlan,
} from './tools'

export interface ToolSchema {
  type: 'function'
  function: { name: string; description: string; parameters: { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties: false } }
}

const fn = (name: string, description: string, properties: Record<string, unknown> = {}, required?: string[]): ToolSchema => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required, additionalProperties: false } },
})

const leverArgs = {
  scenario: { type: 'string', enum: ['none', 'airport', 'rail', 'coordinated', 'optimized'], description: 'Named intervention scenario. Defaults to the current one.' },
}

export const LLM_TOOLS: ToolSchema[] = [
  fn('get_situation_context', 'National situation at the simulated clock: today, Hajj timing, data version and in-scope airport.'),
  fn('assess_airport_pressure', 'Hourly Jeddah (or selected airport) demand against capacity for the next 9 days, first breach, waits, maintenance windows.'),
  fn('assess_mobility', 'Haramain rail and MoTLS bus capacity versus onward demand from Jeddah; onward wait and stranded passengers.'),
  fn('assess_cargo', 'Cargo throughput, shared ground-handling (SAL) pressure and night-shift capacity at the Hajj airports.'),
  fn('assess_readiness', 'Matarat maintenance windows, deferrable work and capital project readiness.'),
  fn('forecast_risk', 'Transparent seven-factor risk ranking of airports and the conventional delay ranking.'),
  fn('study_interventions', 'Outcomes of the five scenarios (none, airport-only, rail-only, coordinated, AI-optimised) with cost and standards met.'),
  fn('validate_plan', 'Checks a scenario against waiting-time and onward-travel standards and constraints.', leverArgs),
  fn('build_action_plan', 'The coordinated action plan: actions by owner, deadlines, benefits, uncertainties and KPIs.'),
  fn('lookup_knowledge', 'Searches the knowledge base (synthetic coordination procedures and official published GACA sources).', { query: { type: 'string' } }, ['query']),
  fn('lookup_prepared_analysis', 'The prepared analysis for this question from the Digital Expert engine, with its figures.', { question: { type: 'string' } }),
]

export const TOOL_STEP: Record<string, AgentStepId | undefined> = {
  get_situation_context: 'orchestrator',
  assess_airport_pressure: 'airports',
  assess_mobility: 'mobility',
  assess_cargo: 'cargo',
  assess_readiness: 'readiness',
  forecast_risk: 'forecast',
  study_interventions: 'simulation',
  validate_plan: 'validation',
  build_action_plan: 'briefing',
  lookup_knowledge: undefined,
  lookup_prepared_analysis: undefined,
}

function scopeOf(req: ExpertRequest): RunScope {
  return { airportId: req.context.airportId ?? 'JED', scenarioId: req.context.scenarioId, clockUtc: new Date(req.context.clockMs).toISOString(), snapshotVersion: DATA_VERSION }
}

export function runLlmTool(name: string, args: Record<string, unknown>, req: ExpertRequest): unknown {
  const scope = scopeOf(req)
  const strip = <T extends { data: unknown; findings: unknown; evidenceRefs: unknown }>(r: T) => ({ data: r.data, findings: r.findings, evidence: r.evidenceRefs })
  switch (name) {
    case 'get_situation_context':
      return strip(getSituationContext(scope, req.question))
    case 'assess_airport_pressure':
      return strip(assessAirportPressure(scope))
    case 'assess_mobility':
      return strip(assessMobility())
    case 'assess_cargo':
      return strip(assessCargo())
    case 'assess_readiness':
      return strip(assessReadiness())
    case 'forecast_risk':
      return strip(forecastRisk())
    case 'study_interventions':
      return strip(studyInterventions())
    case 'validate_plan': {
      const sc = (args.scenario as ScenarioId | undefined) ?? req.context.scenarioId
      const lv: HajjLevers = sc ? scenarioLevers(sc) : req.context.levers ?? NO_LEVERS
      return strip(validatePlan(lv))
    }
    case 'build_action_plan':
      return strip(buildActionPlan(undefined, SIM_NOW_UTC))
    case 'lookup_knowledge':
      return lookupKnowledge(String(args.query ?? req.question))
    case 'lookup_prepared_analysis': {
      const a = answerLocally({ ...req, question: String(args.question ?? req.question) })
      const parts = a.parts ?? [a]
      return parts.map((p) => ({ conclusion: p.conclusion.en, points: p.points.map((x) => x.en), metrics: p.metrics }))
    }
    default:
      throw new Error(`unknown tool ${name}`)
  }
}

const KNOWN_IDS = new Set<string>([
  ...MAINTENANCE.map((m) => m.id),
  ...PROJECTS.map((p) => p.id),
  ...OPERATORS.map((o) => o.id),
  ...AIRPORTS.map((a) => a.icao),
  'KB-HAJJ-COORD', 'KB-MAINT-PEAK', 'KB-RAIL-CAP', 'KB-CARGO-SHARED', 'KB-BUS-PLAN', 'KB-PROCESSING', 'KB-PAX-RIGHTS', 'KB-CAPEX-PRIORITY', 'KB-RESILIENCE',
  DATA_VERSION,
])

const ID = /\b[A-Z]{2,4}(?:-[A-Z0-9]+)+\b/g

export function unknownIdentifiers(answer: string): string[] {
  return [...new Set(answer.match(ID) ?? [])].filter((id) => !KNOWN_IDS.has(id) && !id.startsWith('PLAN-') && !id.startsWith('PUB-') && !id.startsWith('RUN-'))
}

const AR_DIGITS = /[٠-٩]/g
export function numbersIn(text: string): string[] {
  const t = text.replace(AR_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/(\d)٬(?=\d{3})/g, '$1').replace(/(\d)٫(?=\d)/g, '$1.').replace(/(\d),(?=\d{3})/g, '$1')
  return (t.match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n)))
}

/** Numbers in the answer that appear in no tool output, question or scope. Small counts (≤ 12) and years are allowed. */
export function ungroundedNumbers(answer: string, sources: string[]): string[] {
  const known = new Set<string>()
  for (const s of sources) {
    for (const n of numbersIn(s)) {
      const v = Number(n)
      known.add(n)
      known.add(String(Math.round(v)))
      known.add(String(Math.round(v * 10) / 10))
      if (Math.abs(v) <= 2) known.add(String(Math.round(v * 100)))
      if (v >= 1000) known.add(String(Math.round(v / 100) / 10))
      if (v >= 1_000_000) known.add(String(Math.round(v / 100_000) / 10))
    }
  }
  return [...new Set(numbersIn(answer.replace(ID, ' ')))].filter((n) => !known.has(n) && !(Number.isInteger(Number(n)) && (Number(n) <= 12 || (Number(n) >= 2019 && Number(n) <= 2035))))
}
