import type { OperationalSnapshot } from './types'

export function activeIncidents(snap: OperationalSnapshot, _atUtc: string) {
  return snap.incidents.filter((i) => i.status !== 'resolved')
}

export function interruptedCustomers(
  snap: OperationalSnapshot,
  atUtc: string,
  incidentIds?: string[],
) {
  const active = new Set<string>()
  for (const intr of snap.interruptions) {
    if (incidentIds && !incidentIds.includes(intr.incidentId)) continue
    if (intr.endedAtUtc && intr.endedAtUtc <= atUtc) continue
    if (intr.startedAtUtc > atUtc) continue
    active.add(intr.customerGroupId)
  }
  let connections = 0
  for (const cgId of active) {
    const cg = snap.customerGroups.find((g) => g.id === cgId)
    if (cg) connections += cg.connections
  }
  return { groups: [...active], connections }
}

export function substationsNeedingAttention(snap: OperationalSnapshot) {
  return snap.substations.filter((s) =>
    ['constrained', 'outage', 'elevated'].includes(s.status),
  )
}

export function restorationProgress(
  snap: OperationalSnapshot,
  incidentId: string,
  atUtc: string,
) {
  const incident = snap.incidents.find((i) => i.id === incidentId)
  if (!incident) return { initial: 0, restored: 0, pct: 0 }
  let initial = 0
  for (const cgId of incident.customerGroupIds) {
    const cg = snap.customerGroups.find((g) => g.id === cgId)
    if (cg) initial += cg.connections
  }
  const still = interruptedCustomers(snap, atUtc, [incidentId]).connections
  const restored = Math.max(0, initial - still)
  const pct = initial > 0 ? (restored / initial) * 100 : 0
  return { initial, restored, pct }
}

export function customerMinutes(
  snap: OperationalSnapshot,
  atUtc: string,
  incidentIds?: string[],
) {
  const at = new Date(atUtc).getTime()
  let minutes = 0
  for (const intr of snap.interruptions) {
    if (incidentIds && !incidentIds.includes(intr.incidentId)) continue
    const cg = snap.customerGroups.find((g) => g.id === intr.customerGroupId)
    if (!cg) continue
    const start = new Date(intr.startedAtUtc).getTime()
    const end = intr.endedAtUtc ? new Date(intr.endedAtUtc).getTime() : at
    const durMin = Math.max(0, (end - start) / 60000)
    minutes += durMin * cg.connections
  }
  return minutes
}

export function unservedLoadMw(snap: OperationalSnapshot, incidentId: string) {
  const incident = snap.incidents.find((i) => i.id === incidentId)
  if (!incident) return 0
  return snap.feeders
    .filter((f) => incident.feederIds.includes(f.id) && f.interrupted)
    .reduce((s, f) => s + f.loadMw, 0)
}

export function feasibleOptions(
  snap: OperationalSnapshot,
  budgetSarM: number,
  substationId: string,
) {
  const ss = snap.substations.find((s) => s.id === substationId)
  return snap.restorationOptions.filter((opt) => {
    if (opt.costSarM > budgetSarM) return false
    if (opt.prerequisites.includes('tie_line_available')) {
      const tie = snap.feeders.find((f) => f.substationId === substationId && f.connectsTo?.length)
      if (!tie) return false
    }
    if (opt.prerequisites.includes('SS-RYD-118_headroom')) {
      const t118 = snap.transformers.find((t) => t.substationId === 'SS-RYD-118')
      if (!t118 || t118.loadMw / t118.ratingMva > 0.85) return false
    }
    if (ss && opt.id === 'opt-mobile' && opt.costSarM > budgetSarM) return false
    return true
  })
}
