import type { AgentStepId } from '../domain/types'
import type { ExpertDef } from '../features/experts/catalog'
import { STEP_ORDER } from './orchestrator'
import { classify, type ExpertTurnMemory, type Intent } from './expert'
import { splitParts } from './nlu'
import { takes } from './routing'

const O: AgentStepId = 'orchestrator'

/** Specialist agents each kind of question needs. An empty list means the expert answers alone. */
export const INTENT_TEAM: Record<Intent, AgentStepId[]> = {
  briefing_today: [O, 'airports', 'forecast'],
  delays_today: [O, 'airports'],
  what_if: [O, 'airports', 'mobility', 'simulation'],
  data_source: [],
  attention: [O, 'airports', 'mobility', 'cargo', 'readiness', 'forecast'],
  why_jeddah: [O, 'airports', 'mobility', 'readiness', 'forecast'],
  hajj_risks: [O, 'airports', 'mobility', 'cargo', 'readiness', 'forecast'],
  rail_relation: [O, 'airports', 'mobility'],
  no_intervention: [O, 'airports', 'mobility', 'simulation'],
  readiness: [O, 'readiness'],
  cargo_impact: [O, 'cargo', 'airports'],
  rail_scenario: [O, 'mobility', 'simulation'],
  compare_interventions: [O, 'simulation', 'validation'],
  best_combo: [O, 'simulation', 'validation'],
  action_plan: [...STEP_ORDER],
  board_report: [...STEP_ORDER],
  vision_track: [O, 'forecast'],
  capacity_limits: [O, 'forecast', 'readiness'],
  invest_priority: [O, 'forecast', 'readiness'],
  accelerate_project: [O, 'forecast', 'readiness'],
  connectivity: [O, 'forecast'],
  cargo_growth: [O, 'cargo', 'forecast'],
  cargo_scenario: [O, 'cargo', 'simulation'],
  passenger_experience: [O, 'airports', 'mobility'],
  resilience: [O, 'airports', 'mobility', 'cargo'],
  regulatory: [O, 'airports'],
  airport_status: [O, 'airports'],
  forecast: [O, 'forecast'],
  explain_model: [O, 'forecast'],
  architecture: [],
  knowledge: [],
  why: [O],
  multi: [O],
  clarify: [],
  limit: [],
  unknown: [],
}

/** Questions that need the validated plan, so the team runs at full pace. */
const FULL: Intent[] = ['action_plan', 'board_report']

export interface TeamPlan {
  intent: Intent
  steps: AgentStepId[]
  full: boolean
  inScope: boolean
}

export function planTeam(intent: Intent, expert: ExpertDef, previous?: ExpertTurnMemory, question?: string): TeamPlan {
  if (intent === 'multi' && question) {
    const kinds = splitParts(question).slice(0, 3).map((p) => classify(p, previous))
    const plans = kinds.map((k) => planTeam(k, expert, previous))
    const steps = STEP_ORDER.filter((s) => plans.some((p) => p.steps.includes(s)))
    return { intent, steps, full: plans.some((p) => p.full), inScope: plans.every((p) => p.inScope) }
  }
  const inScope = takes(expert, intent)
  const base = intent === 'why' && previous && previous.intent !== 'why' ? INTENT_TEAM[previous.intent] : INTENT_TEAM[intent]
  const steps = base.filter((s) => expert.team.includes(s))
  return { intent, steps: inScope ? steps : [], full: FULL.includes(intent), inScope }
}
