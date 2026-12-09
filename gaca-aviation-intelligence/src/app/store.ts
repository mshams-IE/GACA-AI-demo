import { create } from 'zustand'
import { SIM_NOW_UTC } from '../data/aviation/master'
import { toMs } from '../domain/time'
import type { AgentRun, AgentStepId, Bilingual, ExecutiveAction, Locale } from '../domain/types'
import { NO_LEVERS, type HajjLevers, type ScenarioId } from '../domain/models/hajjModel'
import type { ProjectShift } from '../domain/models/forecast'
import { markStale, type FailureInjection } from '../services/orchestrator'
import type { ExpertAnswer, ExpertTurnMemory } from '../services/expert'
import type { ActionPlan } from '../services/tools'
import type { Deployment } from '../features/architecture/archModel'
import { parseKiosk, type KioskConfig } from '../features/presenter/kiosk'

/** Map layers on the national digital twin. */
export type MapLayer = 'risk' | 'traffic' | 'network' | 'cargo'

export interface TurnScope {
  airportId?: string
  clockMs: number
  scenarioId: ScenarioId
}

export interface ChatTurn {
  id: string
  role: 'user' | 'expert' | 'run' | 'note'
  text?: string
  note?: Bilingual
  answer?: ExpertAnswer
  stream?: { text: string; tools: string[] }
  scope: TurnScope
  runId?: string
  expertId?: string
  team?: { steps: AgentStepId[]; runId?: string; full?: boolean }
  pending?: boolean
}

/** Today's conventional report, or the same data read by the digital experts. */
export type View = 'report' | 'experts'
export type StrategyTab = 'vision' | 'cargo' | 'px' | 'resilience' | 'regulatory'

export type MapCommand = { kind: 'kingdom' | 'airport' | 'region'; id?: string; nonce: number }

interface AppState {
  locale: Locale
  clockMs: number
  clockLive: boolean
  clockPlaying: boolean
  clockSpeed: number
  view: View
  layer: MapLayer
  airportId?: string
  mapCommand?: MapCommand
  /** Airport whose drill-down window is open. */
  reportAirportId?: string
  levers: HajjLevers
  scenarioId: ScenarioId
  projectShift: ProjectShift
  runs: Record<string, AgentRun>
  activeRunId?: string
  failure?: FailureInjection
  paceMs: number
  chat: ChatTurn[]
  expertMemory?: ExpertTurnMemory
  threads: Record<string, { chat: ChatTurn[]; memory?: ExpertTurnMemory }>
  expertBusy: boolean
  busyExpertId?: string
  actions: ExecutiveAction[]
  briefs: ActionPlan[]
  scale: number
  agentExpanded: boolean
  viewRunId?: string
  selectedStep?: AgentStepId
  presenterOpen: boolean
  toast?: { text: Bilingual; nonce: number }
  archDeployment: Deployment
  archTraceRequest?: { kind: 'hajj'; nonce: number }
  reducedMotion: boolean
  map3d: boolean
  expertMode: { kind: 'local' | 'model'; model?: string }
  liveSteps: AgentStepId[]
  expertId: string
  contextOpen: boolean
  strategyTab: StrategyTab
  kiosk?: KioskConfig

  setLocale: (l: Locale) => void
  setClock: (ms: number) => void
  setClockLive: (live: boolean) => void
  tickLive: () => void
  setClockPlaying: (p: boolean) => void
  setClockSpeed: (s: number) => void
  setView: (v: View, opts?: { keepPresenter?: boolean }) => void
  setLayer: (l: MapLayer) => void
  selectAirport: (id?: string, opts?: { fly?: boolean }) => void
  backToKingdom: () => void
  openAirport: (id?: string) => void
  setLevers: (patch: Partial<HajjLevers>) => void
  setScenario: (id: ScenarioId, levers: HajjLevers) => void
  setProjectShift: (s: ProjectShift) => void
  putRun: (run: AgentRun) => void
  setActiveRun: (id?: string) => void
  setFailure: (f?: FailureInjection) => void
  setPace: (paceMs: number) => void
  pushChat: (t: ChatTurn) => void
  updateChat: (id: string, patch: Partial<ChatTurn>) => void
  setExpertMemory: (m?: ExpertTurnMemory, expertId?: string) => void
  clearConversation: () => void
  setExpertBusy: (b: boolean) => void
  addAction: (a: ExecutiveAction) => void
  updateAction: (id: string, patch: Partial<ExecutiveAction>) => void
  saveBrief: (b: ActionPlan) => void
  setScale: (s: number) => void
  setAgentExpanded: (e: boolean) => void
  showTeam: (runId?: string) => void
  selectStep: (id?: AgentStepId) => void
  setPresenterOpen: (o: boolean) => void
  showToast: (text: Bilingual) => void
  resetSession: () => void
  setArchDeployment: (d: Deployment) => void
  requestArchTrace: () => void
  setReducedMotion: (r: boolean) => void
  setMap3d: (on: boolean) => void
  setExpertMode: (m: AppState['expertMode']) => void
  setLiveStep: (step: AgentStepId, on: boolean) => void
  setExpertId: (id: string) => void
  setContextOpen: (open: boolean) => void
  setStrategyTab: (t: StrategyTab) => void
  clearHistory: () => void
}

const LS_KEY = 'gaca-aviation-intel:v1'
interface Persisted {
  actions: ExecutiveAction[]
  briefs: ActionPlan[]
  locale: Locale
  scale: number
  reducedMotion?: boolean
}
function loadPersisted(): Partial<Persisted> {
  try {
    return JSON.parse(localStorage.getItem(LS_KEY) ?? '{}')
  } catch {
    return {}
  }
}
const persisted = typeof localStorage !== 'undefined' ? loadPersisted() : {}

const L = (en: string, ar: string): Bilingual => ({ en, ar })

/** The simulated now: 2 May 2027, 10:00 AST. */
export const DEFAULT_CLOCK = toMs(SIM_NOW_UTC)
/** Fast-forward covers the five days to the forecast peak. */
export const REPLAY_END = DEFAULT_CLOCK + 5 * 24 * 3600_000
let liveAnchor = 0

const bootParams = () => (typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.hash.split('?')[1] ?? window.location.search))

/** People open on Today's report; automated tests open with the digital experts unless the URL says otherwise. */
export const NATURAL_VIEW: View = import.meta.env.MODE === 'test' || (typeof navigator !== 'undefined' && navigator.webdriver) ? 'experts' : 'report'
export const KIOSK = parseKiosk(bootParams())

function startView(): View {
  if (KIOSK) return 'report'
  const q = bootParams().get('view')
  return q === 'report' || q === 'experts' ? q : NATURAL_VIEW
}

function startsLive() {
  if (typeof window === 'undefined') return false
  const q = bootParams()
  if (q.get('clock') === 'replay' || q.get('kiosk')) return false
  if (q.get('clock') === 'live') return true
  return !navigator.webdriver
}

const live = startsLive()
if (live) liveAnchor = Date.now()

function staleIfChanged(s: AppState, next: Partial<AppState>, reason: Bilingual): Partial<AppState> {
  if (s.presenterOpen) return next
  const run = s.activeRunId ? s.runs[s.activeRunId] : undefined
  if (!run || run.state === 'stale' || run.state === 'cancelled' || run.state === 'running') return next
  return { ...next, runs: { ...s.runs, [run.id]: markStale(run, reason) } }
}

const initial = () => ({
  clockMs: DEFAULT_CLOCK,
  clockPlaying: false,
  clockSpeed: 3600,
  layer: 'risk' as MapLayer,
  airportId: undefined,
  reportAirportId: undefined,
  levers: NO_LEVERS,
  scenarioId: 'none' as ScenarioId,
  projectShift: {},
  runs: {},
  activeRunId: undefined,
  failure: undefined,
  paceMs: 1000,
  chat: [],
  expertMemory: undefined,
  threads: {},
  busyExpertId: undefined,
  expertBusy: false,
  agentExpanded: false,
  selectedStep: undefined,
})

export const useApp = create<AppState>((set) => ({
  locale: persisted.locale ?? 'ar',
  actions: KIOSK ? [] : (persisted.actions ?? []),
  briefs: KIOSK ? [] : (persisted.briefs ?? []),
  scale: persisted.scale ?? 1,
  presenterOpen: false,
  archDeployment: 'private',
  reducedMotion: persisted.reducedMotion ?? false,
  map3d: false,
  expertMode: { kind: 'local' },
  liveSteps: [],
  expertId: 'faisal',
  contextOpen: true,
  strategyTab: 'vision' as StrategyTab,
  view: startView(),
  kiosk: KIOSK,
  ...initial(),
  clockLive: live,

  setLocale: (locale) => set({ locale }),
  setClock: (clockMs) => set({ clockMs: Math.max(DEFAULT_CLOCK, Math.min(REPLAY_END, clockMs)), clockLive: false }),
  setClockLive: (on) =>
    set(() => {
      if (!on) return { clockLive: false }
      liveAnchor = Date.now()
      return { clockLive: true, clockPlaying: false, clockMs: DEFAULT_CLOCK }
    }),
  tickLive: () => set((s) => (s.clockLive ? { clockMs: Math.min(REPLAY_END, DEFAULT_CLOCK + Math.floor((Date.now() - liveAnchor) / 1000) * 1000) } : {})),
  setClockPlaying: (clockPlaying) => set(() => (clockPlaying ? { clockPlaying, clockLive: false } : { clockPlaying })),
  setClockSpeed: (clockSpeed) => set({ clockSpeed }),
  setView: (view, opts) => set((s) => (view === s.view ? {} : { view, chat: [], threads: {}, expertMemory: undefined, presenterOpen: opts?.keepPresenter ? s.presenterOpen : false })),
  setLayer: (layer) => set({ layer }),
  selectAirport: (airportId, opts) => set((s) => ({ airportId, mapCommand: opts?.fly === false ? s.mapCommand : airportId ? { kind: 'airport', id: airportId, nonce: Date.now() } : s.mapCommand })),
  backToKingdom: () => set({ airportId: undefined, mapCommand: { kind: 'kingdom', nonce: Date.now() } }),
  openAirport: (reportAirportId) => set({ reportAirportId }),
  setLevers: (patch) => set((s) => staleIfChanged(s, { levers: { ...s.levers, ...patch } }, L('Simulation levers changed', 'تغيرت روافع المحاكاة'))),
  setScenario: (scenarioId, levers) => set((s) => staleIfChanged(s, { scenarioId, levers }, L('Scenario changed', 'تغير السيناريو'))),
  setProjectShift: (projectShift) => set({ projectShift }),
  putRun: (run) => set((s) => ({ runs: { ...s.runs, [run.id]: run } })),
  setActiveRun: (activeRunId) => set({ activeRunId }),
  setFailure: (failure) => set({ failure }),
  setPace: (paceMs) => set({ paceMs }),
  pushChat: (t) =>
    set((s) => {
      if (!t.expertId || t.expertId === s.expertId) return { chat: [...s.chat, t] }
      const th = s.threads[t.expertId] ?? { chat: [] }
      return { threads: { ...s.threads, [t.expertId]: { ...th, chat: [...th.chat, t] } } }
    }),
  updateChat: (id, patch) =>
    set((s) => {
      const up = (chat: ChatTurn[]) => chat.map((t) => (t.id === id ? { ...t, ...patch } : t))
      if (s.chat.some((t) => t.id === id)) return { chat: up(s.chat) }
      return { threads: Object.fromEntries(Object.entries(s.threads).map(([k, th]) => [k, th.chat.some((t) => t.id === id) ? { ...th, chat: up(th.chat) } : th])) }
    }),
  setExpertMemory: (expertMemory, expertId) =>
    set((s) => (!expertId || expertId === s.expertId ? { expertMemory } : { threads: { ...s.threads, [expertId]: { chat: s.threads[expertId]?.chat ?? [], memory: expertMemory } } })),
  clearConversation: () => set({ chat: [], expertMemory: undefined }),
  setExpertBusy: (expertBusy) => set((s) => ({ expertBusy, busyExpertId: expertBusy ? s.expertId : undefined })),
  addAction: (a) => set((s) => ({ actions: [a, ...s.actions] })),
  updateAction: (id, patch) => set((s) => ({ actions: s.actions.map((a) => (a.id === id ? { ...a, ...patch } : a)) })),
  saveBrief: (b) => set((s) => ({ briefs: [b, ...s.briefs.filter((x) => x.id !== b.id)].slice(0, 12) })),
  setScale: (scale) => set({ scale }),
  setAgentExpanded: (agentExpanded) => set({ agentExpanded, viewRunId: undefined }),
  showTeam: (viewRunId) => set({ agentExpanded: true, viewRunId }),
  selectStep: (selectedStep) => set({ selectedStep }),
  setPresenterOpen: (presenterOpen) => set({ presenterOpen }),
  showToast: (text) => set({ toast: { text, nonce: Date.now() } }),
  resetSession: () => set({ ...initial(), mapCommand: { kind: 'kingdom', nonce: Date.now() } }),
  setArchDeployment: (archDeployment) => set({ archDeployment }),
  setStrategyTab: (strategyTab) => set({ strategyTab }),
  requestArchTrace: () => set({ archTraceRequest: { kind: 'hajj', nonce: Date.now() } }),
  setReducedMotion: (reducedMotion) => set({ reducedMotion }),
  setMap3d: (map3d) => set({ map3d }),
  setExpertMode: (expertMode) => set({ expertMode }),
  setLiveStep: (step, on) => set((s) => ({ liveSteps: on ? [...new Set([...s.liveSteps, step])] : s.liveSteps.filter((x) => x !== step) })),
  setExpertId: (expertId) =>
    set((s) => {
      if (expertId === s.expertId) return {}
      const next = s.threads[expertId]
      return { expertId, threads: { ...s.threads, [s.expertId]: { chat: s.chat, memory: s.expertMemory } }, chat: next?.chat ?? [], expertMemory: next?.memory }
    }),
  setContextOpen: (contextOpen) => set({ contextOpen }),
  clearHistory: () => set({ actions: [], briefs: [] }),
}))

useApp.subscribe((s) => {
  if (s.kiosk) return
  try {
    const p: Persisted = { actions: s.actions, briefs: s.briefs, locale: s.locale, scale: s.scale, reducedMotion: s.reducedMotion }
    localStorage.setItem(LS_KEY, JSON.stringify(p))
  } catch {
    /* storage unavailable */
  }
})

export const activeRun = (s: AppState) => (s.activeRunId ? s.runs[s.activeRunId] : undefined)
export const allTurns = (s: Pick<AppState, 'chat' | 'threads'>) => [...s.chat, ...Object.values(s.threads).flatMap((t) => t.chat)]

/** Day index (0–8) of the Hajj window the clock is in, and the hour within the horizon. */
export const clockDay = (ms: number) => Math.max(0, Math.floor((ms - DEFAULT_CLOCK + 10 * 3600_000) / 86_400_000))
export const clockHour = (ms: number) => Math.max(0, Math.floor((ms - DEFAULT_CLOCK) / 3600_000) + 10)
