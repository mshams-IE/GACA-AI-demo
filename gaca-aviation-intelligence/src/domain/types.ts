export type Locale = 'ar' | 'en'

export interface Bilingual {
  en: string
  ar: string
}

export type IsoUtc = string
export type LngLat = [number, number]

/* ------------------------------------------------------------------ */
/* Ecosystem master data                                               */
/* ------------------------------------------------------------------ */

/** The five data providers integrated in GACA's lakehouse, plus GACA itself. */
export type OrgId = 'gaca' | 'sar' | 'sal' | 'airports' | 'matarat' | 'motls'

export interface Organization {
  id: OrgId
  name: Bilingual
  short: Bilingual
  /** Data domains this organisation contributes to the lakehouse (illustrative). */
  domains: Bilingual[]
  color: string
}

export type RegionId = 'riyadh' | 'makkah' | 'madinah' | 'eastern' | 'asir' | 'tabuk' | 'qassim' | 'hail' | 'jazan' | 'najran' | 'bahah' | 'jawf' | 'northern'

export type AirportCategory = 'hub' | 'international' | 'regional' | 'domestic'

export interface Airport {
  /** IATA code, the shared airport identifier across every dataset. */
  id: string
  icao: string
  name: Bilingual
  city: Bilingual
  regionId: RegionId
  coordinates: LngLat
  category: AirportCategory
  operator: Bilingual
  /** Synthetic 2025 passengers (millions), calibrated to GACA's published national total and hub shares. */
  pax2025M: number
  /** Annual design capacity (millions of passengers), illustrative. */
  capacityM: number
  /** Share of international passengers, illustrative. */
  intlShare: number
  /** Receives Hajj pilgrim flights. */
  hajj: boolean
  /** Air cargo handled 2025 (thousand tonnes), synthetic. */
  cargo2025Kt: number
}

export interface RailStation {
  id: string
  name: Bilingual
  coordinates: LngLat
  corridorId: string
  /** Airport this station serves directly, if any. */
  airportId?: string
}

export interface RailCorridor {
  id: string
  name: Bilingual
  operator: OrgId
  stationIds: string[]
  color: string
}

export type ProjectStatus = 'operational' | 'construction' | 'design' | 'planned'

export interface InfraProject {
  id: string
  name: Bilingual
  airportId: string
  owner: OrgId
  status: ProjectStatus
  /** Capacity added (million passengers a year). */
  addsCapacityM: number
  /** Planned year the capacity becomes available. */
  plannedYear: number
  /** Investment (SAR billion), illustrative. */
  capexSarB: number
  /** How many years the programme could realistically be accelerated. */
  maxAccelerationYears: number
  note: Bilingual
}

/* ------------------------------------------------------------------ */
/* Operations                                                          */
/* ------------------------------------------------------------------ */

/** One airport-day in the operational dataset. */
export interface AirportDay {
  airportId: string
  /** YYYY-MM-DD, Riyadh calendar. */
  date: string
  scheduledFlights: number
  /** Passengers handled (arrivals + departures). */
  pax: number
  arrivals: number
  departures: number
  /** Declared daily processing capacity, after maintenance. */
  capacity: number
  delayedDepartures: number
  cancellations: number
  /** On-time performance, 0–1. */
  otp: number
  /** Average delay of delayed flights (minutes). */
  avgDelayMin: number
  /** Passenger experience index 0–100 (synthetic survey + operational composite). */
  pxi: number
  complaints: number
  cargoTonnes: number
}

export interface MaintenanceWindow {
  id: string
  airportId: string
  owner: OrgId
  asset: Bilingual
  fromDate: string
  toDate: string
  /** Daily processing capacity removed while the work is open. */
  capacityLoss: number
  deferrable: boolean
  note: Bilingual
}

export interface MonthlyAirport {
  airportId: string
  /** YYYY-MM */
  month: string
  pax: number
  intlPax: number
  movements: number
  cargoTonnes: number
}

export interface Destination {
  id: string
  city: Bilingual
  country: Bilingual
  coordinates: LngLat
  /** Weekly frequencies from KSA (synthetic). */
  weeklyFlights: number
  market: 'gcc' | 'mena' | 'asia' | 'europe' | 'africa' | 'americas'
  /** Unserved or under-served market with demand signal. */
  opportunity?: boolean
  /** Primary Hajj source market. */
  hajjSource?: boolean
}

/* ------------------------------------------------------------------ */
/* Agents                                                              */
/* ------------------------------------------------------------------ */

export type AgentStepId = 'orchestrator' | 'airports' | 'mobility' | 'cargo' | 'readiness' | 'forecast' | 'simulation' | 'validation' | 'briefing'

export type StepState = 'queued' | 'running' | 'completed' | 'failed' | 'cancelled' | 'stale'
export type RunState = 'running' | 'completed' | 'failed' | 'cancelled' | 'stale'

export interface KeyValue {
  label: Bilingual
  value: string | Bilingual
  tone?: 'neutral' | 'warning' | 'critical' | 'positive'
}

export interface ToolCall {
  tool: string
  startedAtMs: number
  finishedAtMs?: number
  attempt: number
  inputs: KeyValue[]
  findings: KeyValue[]
  /** Datasets and documents the tool read. */
  evidenceRefs: string[]
  error?: Bilingual
}

export interface StepRun {
  id: AgentStepId
  state: StepState
  dependsOn: AgentStepId[]
  startedAtMs?: number
  finishedAtMs?: number
  attempts: number
  toolCalls: ToolCall[]
  summary?: Bilingual
  assumptions: Bilingual[]
  error?: Bilingual
  note?: Bilingual
  activity?: Bilingual
}

export interface RunScope {
  airportId: string
  scenarioId: string
  clockUtc: IsoUtc
  snapshotVersion: string
}

export interface RunEvent {
  type:
    | 'run.started'
    | 'step.started'
    | 'step.progress'
    | 'tool.completed'
    | 'step.failed'
    | 'step.retrying'
    | 'step.blocked'
    | 'recommendation.ready'
    | 'recommendation.withheld'
    | 'run.completed'
    | 'run.cancelled'
    | 'run.stale'
  atMs: number
  stepId?: AgentStepId
  message: Bilingual
}

export interface Recommendation {
  headline: Bilingual
  narrative: Bilingual
  alternatives: Bilingual[]
  unresolved: Bilingual[]
}

export interface AgentRun {
  id: string
  quick?: boolean
  question: string
  scope: RunScope
  state: RunState
  startedAtMs: number
  finishedAtMs?: number
  steps: StepRun[]
  events: RunEvent[]
  recommendation?: Recommendation
  outputs: Partial<ToolOutputs>
}

export interface ToolOutputs {
  context: import('../services/tools').SituationContext
  airports: import('../services/tools').AirportPressure
  mobility: import('../services/tools').MobilityAssessment
  cargo: import('../services/tools').CargoAssessment
  readiness: import('../services/tools').ReadinessAssessment
  forecast: import('../services/tools').RiskForecast
  simulation: import('../services/tools').InterventionStudy
  validation: import('../services/tools').ValidationResult
  brief: import('../services/tools').ActionPlan
}

export interface ExecutiveAction {
  id: string
  owner: OrgId
  action: Bilingual
  dueUtc: IsoUtc
  status: 'open' | 'in_review' | 'closed'
  createdUtc: IsoUtc
  runId?: string
  briefId?: string
}
