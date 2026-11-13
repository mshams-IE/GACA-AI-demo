import { SNAPSHOT } from '../data/snapshot'
import { computeKpis, incidentsInScope, isIncidentActive, regionSummaries } from '../domain/analytics'
import { IDX, substationCondition } from '../domain/network'
import { formatTime, toIso } from '../domain/time'
import type { AgentStepId, KeyValue, Locale, RunScope } from '../domain/types'
import { answerLocally, type ExpertRequest } from './expert'
import {
  assessSubstationCondition, calculateCustomerImpact, evaluateRestorationOptions, getIncidentContext, traceAffectedNetwork, validateRecommendation, type ToolResult,
} from './tools'

export interface ToolSchema {
  type: 'function'
  function: { name: string; description: string; parameters: { type: 'object'; properties: Record<string, unknown>; required?: string[]; additionalProperties: false } }
}

const incidentArg = { incident_id: { type: 'string', description: 'Incident id, e.g. INC-RYD-0812-01. Defaults to the incident in the current scope.' } }
const planArgs = {
  ...incidentArg,
  budget_sar_m: { type: 'number', description: 'Budget in SAR millions (2 to 10). Defaults to the current scope.' },
  demand_growth_pct: { type: 'number', description: 'Demand above forecast peak, percent (0 to 12).' },
  window_hours: { type: 'number', description: 'Restoration window in hours: 6, 12 or 24.' },
}
const fn = (name: string, description: string, properties: Record<string, unknown> = {}, required?: string[]): ToolSchema => ({
  type: 'function',
  function: { name, description, parameters: { type: 'object', properties, required, additionalProperties: false } },
})

export const LLM_TOOLS: ToolSchema[] = [
  fn('get_national_situation', 'National KPIs, active incidents and regional supply reserve at the current clock.'),
  fn('get_incident_context', 'Incident phase, severity, timeline, suspected driver (and whether it is confirmed) and regional context.', incidentArg),
  fn('trace_affected_network', 'Interrupted feeders, buses and the declared normally-open ties for an incident.', incidentArg),
  fn('assess_substation_condition', 'Transformer loading against limits, temperatures, DGA, maintenance and second-trip exposure for the incident substation.', incidentArg),
  fn('calculate_customer_impact', 'Deduplicated interrupted connections, customer groups and critical facilities for an incident.', incidentArg),
  fn('evaluate_restoration_options', 'Best restoration plan within budget and window versus baseline, excluded options with reasons, and the budget curve.', planArgs),
  fn('validate_recommendation', 'Checks prerequisites, limits and evidence for the recommended plan.', planArgs),
  fn('get_substation', 'Status, loading, health index and interrupted feeders of one substation.', { substation_id: { type: 'string', description: 'Substation id, e.g. SS-RYD-247' } }, ['substation_id']),
  fn('lookup_prepared_analysis', 'The workspace’s own prepared analysis for a question in the current scope, including figures and recommended next actions.', { question: { type: 'string' } }, ['question']),
]

export const TOOL_STEP: Record<string, AgentStepId> = {
  get_national_situation: 'orchestrator',
  get_incident_context: 'orchestrator',
  trace_affected_network: 'topology',
  assess_substation_condition: 'diagnostics',
  calculate_customer_impact: 'customer',
  evaluate_restoration_options: 'planning',
  validate_recommendation: 'validation',
  get_substation: 'diagnostics',
  lookup_prepared_analysis: 'briefing',
}

const kv = (items: KeyValue[], l: Locale) => items.map((k) => ({ label: k.label[l], value: typeof k.value === 'string' ? k.value : k.value[l] }))
const compact = <T,>(r: ToolResult<T>, l: Locale, extra?: Record<string, unknown>) => ({ findings: kv(r.findings, l), evidence: r.evidenceRefs, ...extra })

function scopeFor(req: ExpertRequest, args: Record<string, unknown>): RunScope {
  const c = req.context
  let incidentId = typeof args.incident_id === 'string' && IDX.incident.has(args.incident_id) ? args.incident_id : c.incidentId
  if (!incidentId || !isIncidentActive(IDX.incident.get(incidentId)!, c.clockMs)) {
    incidentId = incidentsInScope(c.clockMs, c.regionId ? { regionId: c.regionId } : {}).find((i) => isIncidentActive(i, c.clockMs))?.id ?? incidentId
  }
  const num = (v: unknown, lo: number, hi: number, d: number) => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d)
  return {
    incidentId,
    substationId: incidentId ? IDX.incident.get(incidentId)!.substationId : c.substationId,
    regionId: c.regionId,
    budgetSarM: num(args.budget_sar_m, 2, 10, c.budgetSarM),
    demandGrowthPct: num(args.demand_growth_pct, 0, 12, c.demandGrowthPct),
    windowHours: [6, 12, 24].includes(args.window_hours as number) ? (args.window_hours as number) : c.windowHours,
    clockUtc: toIso(c.clockMs),
    snapshotVersion: SNAPSHOT.version,
  }
}

export function runLlmTool(name: string, args: Record<string, unknown>, req: ExpertRequest): unknown {
  const l = req.locale
  const c = req.context
  if (name === 'get_national_situation') {
    const k = computeKpis(c.clockMs, c.window)
    return {
      clock: formatTime(c.clockMs, l),
      activeIncidents: k.activeIncidents,
      criticalIncidents: k.criticalIncidents,
      interruptedConnections: k.interrupted.connections,
      criticalFacilitiesAffected: k.interrupted.critical,
      substationsNeedingAttention: k.attentionIds.map((id) => `${id} ${IDX.substation.get(id)!.name[l]}`),
      restorationProgressPct: Math.round(k.progress.pct),
      incidents: SNAPSHOT.incidents.filter((i) => isIncidentActive(i, c.clockMs)).map((i) => ({ id: i.id, title: i.title[l], severity: i.severity, substation: i.substationId })),
      regions: regionSummaries(c.clockMs)
        .filter((r) => r.activeIncidents || r.stressed || r.attention)
        .map((r) => ({ region: SNAPSHOT.regions.find((x) => x.id === r.regionId)!.name[l], interrupted: r.interrupted, activeIncidents: r.activeIncidents, reserveMw: Math.round(r.reserveMw), reservePct: Math.round(r.reservePct * 10) / 10, stressed: r.stressed })),
    }
  }
  if (name === 'get_substation') {
    const id = String(args.substation_id ?? '')
    const ss = IDX.substation.get(id)
    if (!ss) return { error: `Unknown substation ${id}`, known: SNAPSHOT.substations.map((s) => s.id) }
    const cond = substationCondition(id, c.clockMs)
    return { id, name: ss.name[l], status: cond.status, maxLoadPct: Math.round(cond.maxLoadPct), healthIndex: cond.healthIndex, nMinus1Secure: cond.nMinus1, interruptedFeeders: cond.interruptedFeeders, reasons: cond.reasons.map((r) => r[l]) }
  }
  if (name === 'lookup_prepared_analysis') {
    const a = answerLocally({ ...req, question: String(args.question ?? req.question) })
    return { conclusion: a.conclusion[l], points: a.points.map((x) => x[l]), metrics: kv(a.metrics, l), basis: a.basis[l] }
  }
  const scope = scopeFor(req, args)
  if (!scope.incidentId) return { error: 'No active incident in scope' }
  switch (name) {
    case 'get_incident_context': {
      const r = getIncidentContext(scope)
      return compact(r, l, { suspectedDriver: r.data.suspectedDriver[l], driverConfirmed: r.data.driverConfirmed, uncertainty: r.data.uncertainty[l] })
    }
    case 'trace_affected_network':
      return compact(traceAffectedNetwork(scope), l)
    case 'assess_substation_condition':
      return compact(assessSubstationCondition(scope), l)
    case 'calculate_customer_impact':
      return compact(calculateCustomerImpact(scope), l)
    case 'evaluate_restoration_options': {
      const r = evaluateRestorationOptions(scope)
      const title = (id: string) => SNAPSHOT.options.find((o) => o.id === id)?.title[l] ?? id
      return compact(r, l, {
        budgetSarM: scope.budgetSarM,
        windowHours: scope.windowHours,
        demandGrowthPct: scope.demandGrowthPct,
        plan: r.data.plan.optionIds.map(title),
        planCostSarM: r.data.plan.costSarM,
        restoredInWindow: r.data.plan.restoredInWindow,
        totalInterrupted: r.data.totalInterrupted,
        remainingExposedConnections: r.data.plan.exposureConnections,
        baselineRestoredInWindow: r.data.baseline.restoredInWindow,
        excluded: r.data.excluded.filter((e) => e.reason !== 'not_selected').map((e) => ({ option: title(e.optionId), reason: e.reason, detail: e.detail[l] })),
        marginalNote: r.data.marginalNote?.[l],
        note: l === 'ar' ? 'نقل الأحمال حساب استرشادي وليس خطة تحويل' : 'Load-transfer figures are indicative, not a switching plan',
      })
    }
    case 'validate_recommendation': {
      const plan = evaluateRestorationOptions(scope).data
      const cond = assessSubstationCondition(scope).data
      return compact(validateRecommendation(scope, plan, cond), l)
    }
  }
  return { error: `Unknown tool ${name}` }
}

/* ---------- grounding ---------- */

const AR_DIGITS = /[٠-٩]/g
export function numbersIn(text: string): string[] {
  const t = text.replace(AR_DIGITS, (d) => String(d.charCodeAt(0) - 0x0660)).replace(/(\d)٬(?=\d{3})/g, '$1').replace(/(\d)٫(?=\d)/g, '$1.').replace(/(\d),(?=\d{3})/g, '$1')
  return (t.match(/\d+(?:\.\d+)?/g) ?? []).map((n) => String(Number(n)))
}

const ASSET_NAMES = [...SNAPSHOT.substations.flatMap((s) => [s.name.en, s.name.ar]), ...SNAPSHOT.incidents.flatMap((i) => [i.title.en, i.title.ar])].sort((a, b) => b.length - a.length)
const ASSET_ID = /\b[A-Z]{2,4}(?:-[A-Z0-9]+)+\b/g

/** Strips asset names and identifiers, whose digits are labels rather than figures. */
export function withoutAssetLabels(text: string): string {
  let t = text.replace(ASSET_ID, ' ')
  for (const n of ASSET_NAMES) t = t.split(n).join(' ')
  return t
}

/** Numbers in the answer that appear in no tool output, question or scope. Small counts (≤ 12) are allowed. */
export function ungroundedNumbers(answer: string, sources: string[]): string[] {
  const known = new Set<string>()
  for (const s of sources) {
    for (const n of numbersIn(s)) {
      known.add(n)
      const v = Number(n)
      known.add(String(Math.round(v)))
      known.add(String(Math.round(v * 10) / 10))
      if (v >= 1000) known.add(String(Math.round(v / 100) / 10))
      if (v >= 1_000_000) known.add(String(Math.round(v / 100_000) / 10))
    }
  }
  return [...new Set(numbersIn(withoutAssetLabels(answer)))].filter((n) => !known.has(n) && !(Number.isInteger(Number(n)) && Number(n) <= 12))
}
