export type ExpertId =
  | 'customer-revenue'
  | 'grid-operations'
  | 'strategy-growth'
  | 'data-commercial'

export type Locale = 'en' | 'ar'

export type WorkflowStepId = 'scope' | 'policy' | 'analysis' | 'evidence'

export interface WorkflowStep {
  id: WorkflowStepId
  status: 'pending' | 'running' | 'done'
  detail: string
  detailAr: string
}

export interface EvidencePackage {
  dataProducts: { id: string; name: string; nameAr: string }[]
  assumptions: string[]
  assumptionsAr: string[]
  calculations: string[]
  calculationsAr: string[]
  trace: { at: string; action: string; actionAr: string }[]
}

export interface SimulationResponse {
  traceId: string
  narrative: string
  narrativeAr: string
  evidence: EvidencePackage
  workflow: WorkflowStep[]
}

export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  contentAr?: string
  traceId?: string
  evidence?: EvidencePackage
  workflow?: WorkflowStep[]
  stale?: boolean
  createdAt: number
}

export type ProductAccessStatus =
  | 'available'
  | 'requested'
  | 'pending'
  | 'approved'
  | 'reused'

export interface DataProduct {
  id: string
  name: string
  nameAr: string
  domain: string
  domainAr: string
  description: string
  descriptionAr: string
  tier: 'internal' | 'partner' | 'aggregate'
  schema: { field: string; type: string; description: string }[]
  lineage: string[]
  refresh: string
}

export interface SaudiRegion {
  id: string
  name: string
  nameAr: string
  path: string
  cx: number
  cy: number
  saidi: number
  demandMw: number
  connections: number
}
