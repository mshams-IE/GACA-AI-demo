import { create } from 'zustand'
import i18n from '../i18n'
import type { ChatMessage, ExpertId, EvidencePackage, WorkflowStep } from '../types'

interface ExpertSession {
  messages: ChatMessage[]
  lastEvidence?: EvidencePackage
  lastWorkflow?: WorkflowStep[]
  lastTraceId?: string
}

export interface ScenarioState {
  selectedRegionId: string
  interventionBudgetM: number
  demandGrowthPct: number
  billTariffAdjPct: number
  evScreeningRadius: number
}

interface AppState {
  locale: 'en' | 'ar'
  presentationMode: boolean
  sessions: Record<ExpertId, ExpertSession>
  scenario: ScenarioState
  productStatus: Record<string, 'available' | 'requested' | 'pending' | 'approved' | 'reused'>
  verifyOpen: boolean
  workflowOpen: boolean
  setLocale: (locale: 'en' | 'ar') => void
  togglePresentation: () => void
  addMessage: (expert: ExpertId, message: ChatMessage) => void
  markStaleMessages: (expert: ExpertId) => void
  setSessionMeta: (
    expert: ExpertId,
    meta: { evidence: EvidencePackage; workflow: WorkflowStep[]; traceId: string },
  ) => void
  patchScenario: (patch: Partial<ScenarioState>) => void
  setProductStatus: (id: string, status: AppState['productStatus'][string]) => void
  setVerifyOpen: (open: boolean) => void
  setWorkflowOpen: (open: boolean) => void
}

const emptySession = (): ExpertSession => ({ messages: [] })

export const useAppStore = create<AppState>((set) => ({
  locale: 'en',
  presentationMode: false,
  sessions: {
    'customer-revenue': emptySession(),
    'grid-operations': emptySession(),
    'strategy-growth': emptySession(),
    'data-commercial': emptySession(),
  },
  scenario: {
    selectedRegionId: 'riyadh',
    interventionBudgetM: 250,
    demandGrowthPct: 4.2,
    billTariffAdjPct: 0,
    evScreeningRadius: 15,
  },
  productStatus: {},
  verifyOpen: false,
  workflowOpen: false,
  setLocale: (locale) => {
    document.documentElement.lang = locale === 'ar' ? 'ar' : 'en'
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
    void i18n.changeLanguage(locale)
    set({ locale })
  },
  togglePresentation: () =>
    set((s) => {
      const next = !s.presentationMode
      document.documentElement.dataset.presentation = next ? 'true' : 'false'
      return { presentationMode: next }
    }),
  addMessage: (expert, message) =>
    set((s) => ({
      sessions: {
        ...s.sessions,
        [expert]: {
          ...s.sessions[expert],
          messages: [...s.sessions[expert].messages, message],
        },
      },
    })),
  markStaleMessages: (expert) =>
    set((s) => ({
      sessions: {
        ...s.sessions,
        [expert]: {
          ...s.sessions[expert],
          messages: s.sessions[expert].messages.map((m) =>
            m.role === 'assistant' ? { ...m, stale: true } : m,
          ),
        },
      },
    })),
  setSessionMeta: (expert, meta) =>
    set((s) => ({
      sessions: {
        ...s.sessions,
        [expert]: {
          ...s.sessions[expert],
          lastEvidence: meta.evidence,
          lastWorkflow: meta.workflow,
          lastTraceId: meta.traceId,
        },
      },
    })),
  patchScenario: (patch) =>
    set((s) => {
      const experts: ExpertId[] = [
        'customer-revenue',
        'grid-operations',
        'strategy-growth',
        'data-commercial',
      ]
      const sessions = { ...s.sessions }
      for (const e of experts) {
        sessions[e] = {
          ...sessions[e],
          messages: sessions[e].messages.map((m) =>
            m.role === 'assistant' ? { ...m, stale: true } : m,
          ),
        }
      }
      return {
        scenario: { ...s.scenario, ...patch },
        sessions,
      }
    }),
  setProductStatus: (id, status) =>
    set((s) => ({
      productStatus: { ...s.productStatus, [id]: status },
    })),
  setVerifyOpen: (verifyOpen) => set({ verifyOpen }),
  setWorkflowOpen: (workflowOpen) => set({ workflowOpen }),
}))
