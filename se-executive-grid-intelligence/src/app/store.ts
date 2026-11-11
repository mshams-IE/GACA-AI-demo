import { create } from 'zustand'
import { SNAPSHOT } from '../data/operationalSnapshot'
import type { AgentRun, ExecutiveAction, Locale } from '../domain/types'

export interface ChatTurn {
  id: string
  question: string
  questionScope: {
    regionId?: string
    substationId?: string
    incidentId?: string
    budgetSarM: number
    clockUtc: string
  }
  replyEn: string
  replyAr: string
  stale?: boolean
  runId?: string
}

interface DashboardState {
  locale: Locale
  presentation: boolean
  distractionFree: boolean
  clockUtc: string
  regionId?: string
  substationId?: string
  incidentId: string
  budgetSarM: number
  demandStressPct: number
  agentRun?: AgentRun
  agentExpanded: boolean
  runs: AgentRun[]
  chat: ChatTurn[]
  actions: ExecutiveAction[]
  presenterActive: boolean
  presenterStep: number
  setLocale: (l: Locale) => void
  togglePresentation: () => void
  toggleDistractionFree: () => void
  selectRegion: (id?: string) => void
  selectSubstation: (id?: string) => void
  selectIncident: (id: string) => void
  setBudget: (m: number) => void
  setDemandStress: (pct: number) => void
  resetKingdom: () => void
  markStale: () => void
  setAgentRun: (run: AgentRun) => void
  setAgentExpanded: (v: boolean) => void
  addChat: (t: ChatTurn) => void
  addAction: (a: ExecutiveAction) => void
  setPresenter: (active: boolean, step?: number) => void
}

if (typeof document !== 'undefined') {
  document.documentElement.lang = 'ar'
  document.documentElement.dir = 'rtl'
}

export const useDashboard = create<DashboardState>((set, get) => ({
  locale: 'ar',
  presentation: false,
  distractionFree: false,
  clockUtc: SNAPSHOT.simClockUtc,
  incidentId: 'INC-RYD-2025-0814',
  substationId: 'SS-RYD-247',
  regionId: 'riyadh',
  budgetSarM: 5,
  demandStressPct: 0,
  agentExpanded: false,
  runs: [],
  chat: [],
  actions: [],
  presenterActive: false,
  presenterStep: 0,
  setLocale: (locale) => {
    document.documentElement.lang = locale
    document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr'
    set({ locale })
  },
  togglePresentation: () =>
    set((s) => {
      const next = !s.presentation
      document.documentElement.dataset.presentation = next ? 'large' : ''
      return { presentation: next }
    }),
  toggleDistractionFree: () =>
    set((s) => {
      const next = !s.distractionFree
      document.documentElement.dataset.distractionFree = next ? 'true' : 'false'
      return { distractionFree: next }
    }),
  selectRegion: (regionId) =>
    set((s) => ({
      regionId,
      substationId: regionId === 'riyadh' ? s.substationId : undefined,
      chat: s.chat.map((c) => ({ ...c, stale: true })),
      agentRun: s.agentRun ? { ...s.agentRun, state: 'stale' } : undefined,
    })),
  selectSubstation: (substationId) => {
    const ss = SNAPSHOT.substations.find((x) => x.id === substationId)
    set((s) => ({
      substationId,
      regionId: ss?.regionId ?? s.regionId,
      chat: s.chat.map((c) => ({ ...c, stale: true })),
      agentRun: s.agentRun ? { ...s.agentRun, state: 'stale' } : undefined,
    }))
  },
  selectIncident: (incidentId) => {
    const inc = SNAPSHOT.incidents.find((i) => i.id === incidentId)
    set((s) => ({
      incidentId,
      substationId: inc?.substationId,
      chat: s.chat.map((c) => ({ ...c, stale: true })),
      agentRun: s.agentRun ? { ...s.agentRun, state: 'stale' } : undefined,
    }))
  },
  setBudget: (budgetSarM) =>
    set((s) => ({
      budgetSarM,
      chat: s.chat.map((c) => ({ ...c, stale: true })),
      agentRun: s.agentRun ? { ...s.agentRun, state: 'stale' } : undefined,
    })),
  setDemandStress: (demandStressPct) => set({ demandStressPct }),
  resetKingdom: () =>
    set({
      regionId: undefined,
      substationId: undefined,
      incidentId: 'INC-RYD-2025-0814',
    }),
  markStale: () =>
    set((s) => ({
      chat: s.chat.map((c) => ({ ...c, stale: true })),
      agentRun: s.agentRun ? { ...s.agentRun, state: 'stale' } : undefined,
    })),
  setAgentRun: (run) => set((s) => ({ agentRun: run, runs: [...s.runs, run] })),
  setAgentExpanded: (agentExpanded) => set({ agentExpanded }),
  addChat: (t) => set((s) => ({ chat: [...s.chat, t] })),
  addAction: (a) => set((s) => ({ actions: [...s.actions, a] })),
  setPresenter: (presenterActive, presenterStep) =>
    set({ presenterActive, presenterStep: presenterStep ?? get().presenterStep }),
}))
