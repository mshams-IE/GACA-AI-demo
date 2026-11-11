import {
  customerMinutes,
  feasibleOptions,
  interruptedCustomers,
  unservedLoadMw,
} from '../../domain/analytics'
import type { OperationalSnapshot } from '../../domain/types'

export type ToolContext = {
  snapshot: OperationalSnapshot
  clockUtc: string
  regionId?: string
  substationId?: string
  incidentId?: string
  budgetSarM: number
}

export function getIncidentContext(ctx: ToolContext) {
  const incident = ctx.incidentId
    ? ctx.snapshot.incidents.find((i) => i.id === ctx.incidentId)
    : ctx.snapshot.incidents.find((i) => i.status !== 'resolved')
  return {
    incident,
    snapshotAt: ctx.clockUtc,
    regionId: ctx.regionId ?? incident?.substationId
      ? ctx.snapshot.substations.find((s) => s.id === incident?.substationId)?.regionId
      : undefined,
  }
}

export function traceAffectedNetwork(ctx: ToolContext) {
  const incident = ctx.snapshot.incidents.find(
    (i) => i.id === (ctx.incidentId ?? 'INC-RYD-2025-0814'),
  )
  if (!incident) return { feeders: [], ties: [] }
  const feeders = ctx.snapshot.feeders.filter((f) => incident.feederIds.includes(f.id))
  const ties = feeders.flatMap((f) => f.connectsTo ?? [])
  return { feeders, ties, substationId: incident.substationId }
}

export function assessSubstationCondition(ctx: ToolContext) {
  const sid = ctx.substationId ?? 'SS-RYD-247'
  const ss = ctx.snapshot.substations.find((s) => s.id === sid)
  const transformers = ctx.snapshot.transformers.filter((t) => t.substationId === sid)
  return { substation: ss, transformers, alarms: transformers.filter((t) => t.condition === 'alarm') }
}

export function calculateCustomerImpact(ctx: ToolContext) {
  const ids = ctx.incidentId ? [ctx.incidentId] : undefined
  const impact = interruptedCustomers(ctx.snapshot, ctx.clockUtc, ids)
  const facilities = ctx.snapshot.criticalFacilities.filter(
    (f) =>
      impact.groups.includes(f.customerGroupId) ||
      ctx.snapshot.incidents
        .find((i) => i.id === (ctx.incidentId ?? 'INC-RYD-2025-0814'))
        ?.customerGroupIds.includes(f.customerGroupId),
  )
  const minutes = customerMinutes(ctx.snapshot, ctx.clockUtc, ids)
  return { ...impact, criticalFacilities: facilities, customerMinutes: minutes }
}

export function evaluateRestorationOptions(ctx: ToolContext) {
  const sid = ctx.substationId ?? 'SS-RYD-247'
  const feasible = feasibleOptions(ctx.snapshot, ctx.budgetSarM, sid)
  const ranked = [...feasible].sort((a, b) => b.customersRestored - a.customersRestored)
  return { budgetSarM: ctx.budgetSarM, options: ranked, all: ctx.snapshot.restorationOptions }
}

export function validateRecommendation(ctx: ToolContext, optionId: string) {
  const sid = ctx.substationId ?? 'SS-RYD-247'
  const opt = ctx.snapshot.restorationOptions.find((o) => o.id === optionId)
  if (!opt) return { valid: false, issues: ['option_not_found'] }
  const feasible = feasibleOptions(ctx.snapshot, ctx.budgetSarM, sid)
  if (!feasible.some((o) => o.id === optionId)) {
    return { valid: false, issues: ['exceeds_budget_or_prerequisites'] }
  }
  const mw = unservedLoadMw(ctx.snapshot, ctx.incidentId ?? 'INC-RYD-2025-0814')
  if (opt.id === 'opt-transfer' && mw > 80) {
    return {
      valid: true,
      issues: ['tie_transfer_requires_operational_review'],
      note: 'Indicative transfer — not an authorised switching plan',
    }
  }
  return { valid: true, issues: [] as string[] }
}

export function buildExecutiveBrief(ctx: ToolContext, optionId: string) {
  const incident = ctx.snapshot.incidents.find(
    (i) => i.id === (ctx.incidentId ?? 'INC-RYD-2025-0814'),
  )
  const opt = ctx.snapshot.restorationOptions.find((o) => o.id === optionId)
  const impact = calculateCustomerImpact(ctx)
  return { incident, option: opt, impact, snapshotAt: ctx.clockUtc }
}
