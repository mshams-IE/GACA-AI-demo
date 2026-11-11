export type Locale = 'ar' | 'en'

export type IncidentSeverity = 'critical' | 'major' | 'minor'
export type IncidentStatus = 'active' | 'investigating' | 'restoring' | 'resolved'
export type AssetStatus = 'normal' | 'elevated' | 'constrained' | 'outage'

export interface Region {
  id: string
  nameEn: string
  nameAr: string
}

export interface Transformer {
  id: string
  substationId: string
  ratingMva: number
  loadMw: number
  tempC: number
  condition: 'normal' | 'warning' | 'alarm'
  observedAtUtc: string
}

export interface Feeder {
  id: string
  substationId: string
  name: string
  loadMw: number
  customerGroupIds: string[]
  interrupted: boolean
  connectsTo?: string[]
}

export interface Substation {
  id: string
  nameEn: string
  nameAr: string
  regionId: string
  lng: number
  lat: number
  voltageKv: number
  status: AssetStatus
  transformerIds: string[]
  feederIds: string[]
  maxExportMw: number
  observedAtUtc: string
}

export interface CustomerGroup {
  id: string
  connections: number
  category: 'residential' | 'commercial' | 'industrial'
}

export interface CustomerInterruption {
  customerGroupId: string
  incidentId: string
  startedAtUtc: string
  endedAtUtc?: string
}

export interface CriticalFacility {
  id: string
  nameEn: string
  nameAr: string
  category: string
  lng: number
  lat: number
  customerGroupId: string
  priority: 1 | 2 | 3
  served: boolean
}

export interface IncidentMilestone {
  atUtc: string
  labelEn: string
  labelAr: string
}

export interface Incident {
  id: string
  titleEn: string
  titleAr: string
  substationId: string
  feederIds: string[]
  severity: IncidentSeverity
  eventAtUtc: string
  detectedAtUtc: string
  status: IncidentStatus
  suspectedDriverEn: string
  suspectedDriverAr: string
  confirmed: boolean
  milestones: IncidentMilestone[]
  customerGroupIds: string[]
}

export interface RestorationOption {
  id: string
  labelEn: string
  labelAr: string
  costSarM: number
  durationHoursMin: number
  durationHoursMax: number
  customersRestored: number
  remainingExposure: number
  prerequisites: string[]
  measureEn: string
  measureAr: string
}

export interface ExecutiveAction {
  id: string
  owner: string
  actionEn: string
  actionAr: string
  dueAtUtc: string
  status: 'open' | 'in_review' | 'closed'
  briefId?: string
  runId?: string
}

export type AgentStepId =
  | 'orchestrator'
  | 'topology'
  | 'diagnostics'
  | 'customer'
  | 'planning'
  | 'validation'
  | 'briefing'

export type AgentStepState = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled' | 'stale'

export interface ToolCallRecord {
  tool: string
  inputs: Record<string, unknown>
  outputs: Record<string, unknown>
  durationMs: number
  evidenceRefs: string[]
}

export interface AgentStepRun {
  id: AgentStepId
  state: AgentStepState
  startedAt?: string
  completedAt?: string
  toolCalls: ToolCallRecord[]
  summaryEn?: string
  summaryAr?: string
  error?: string
}

export interface AgentRun {
  id: string
  question: string
  scope: {
    regionId?: string
    substationId?: string
    incidentId?: string
    budgetSarM: number
    snapshotAtUtc: string
  }
  state: 'running' | 'completed' | 'failed' | 'cancelled' | 'stale'
  steps: AgentStepRun[]
  events: { type: string; at: string; payload?: Record<string, unknown> }[]
  recommendation?: {
    optionId: string
    narrativeEn: string
    narrativeAr: string
  }
}

export interface OperationalSnapshot {
  version: string
  capturedAtUtc: string
  simClockUtc: string
  regions: Region[]
  substations: Substation[]
  transformers: Transformer[]
  feeders: Feeder[]
  customerGroups: CustomerGroup[]
  interruptions: CustomerInterruption[]
  criticalFacilities: CriticalFacility[]
  incidents: Incident[]
  restorationOptions: RestorationOption[]
  regionalStress: Record<
    string,
    { demandIncreaseMw: number; capacityReductionMw: number }
  >
}
