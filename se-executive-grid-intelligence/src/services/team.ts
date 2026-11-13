import type { AgentStepId } from '../domain/types'
import type { ExpertDef } from '../features/experts/catalog'
import { STEP_ORDER } from './orchestrator'
import type { ExpertTurnMemory, Intent } from './expert'

const O: AgentStepId = 'orchestrator'

/** Specialists each kind of question needs. An empty list means the expert answers alone. */
export const INTENT_TEAM: Record<Intent, AgentStepId[]> = {
  concern_now: [O, 'topology', 'diagnostics', 'customer'],
  region_impact: [O, 'customer'],
  attention: [O, 'diagnostics'],
  substation_status: [O, 'topology', 'diagnostics', 'customer'],
  cause: [O, 'diagnostics'],
  second_trip: [O, 'diagnostics'],
  customers: [O, 'topology', 'customer'],
  critical_facility: [O, 'topology', 'customer'],
  restoration_eta: [O, 'topology', 'planning'],
  compare_options: [O, 'planning', 'validation'],
  budget_change: [O, 'planning', 'validation'],
  demand_scenario: [O, 'planning', 'validation'],
  other_option: [O, 'planning'],
  brief: [...STEP_ORDER],
  recommend: [...STEP_ORDER],
  why: [O],
  architecture: [],
  unknown: [],
}

/** Questions that need the validated recommendation, so the team runs at full pace. */
const FULL: Intent[] = ['brief', 'recommend']

export interface TeamPlan {
  intent: Intent
  steps: AgentStepId[]
  full: boolean
  inScope: boolean
}

export function planTeam(intent: Intent, expert: ExpertDef, previous?: ExpertTurnMemory): TeamPlan {
  const inScope = expert.intents === 'all' || expert.intents.includes(intent)
  const base = intent === 'why' && previous && previous.intent !== 'why' ? INTENT_TEAM[previous.intent] : INTENT_TEAM[intent]
  const steps = base.filter((s) => expert.team.includes(s))
  return { intent, steps: inScope ? steps : [], full: FULL.includes(intent), inScope }
}
