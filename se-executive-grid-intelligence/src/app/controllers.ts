import { SNAPSHOT } from '../data/snapshot'
import { incidentsInScope, isIncidentActive } from '../domain/analytics'
import { HOUR, toIso } from '../domain/time'
import type { Bilingual, ExecutiveAction } from '../domain/types'
import { LocalExpertProvider, type ExpertAction, type ExpertProvider } from '../services/expert'
import { AgentRunner } from '../services/orchestrator'
import { probeExpertEndpoint, RemoteExpertProvider, type HistoryTurn } from '../services/remoteExpert'
import { useApp, type ChatTurn, type TurnScope } from './store'

let runner: AgentRunner | undefined
let provider: ExpertProvider = new LocalExpertProvider()
let navigate: ((path: string) => void) | undefined

export function setExpertProvider(p: ExpertProvider) {
  provider = p
}
export function bindNavigate(fn: (path: string) => void) {
  navigate = fn
}
export const go = (path: string) => navigate?.(path)

const L = (en: string, ar: string): Bilingual => ({ en, ar })
const uid = (p: string) => `${p}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`

function turnScope(): TurnScope {
  const s = useApp.getState()
  return { regionId: s.regionId, substationId: s.substationId, incidentId: s.incidentId, budgetSarM: s.budgetSarM, demandGrowthPct: s.demandGrowthPct, windowHours: s.windowHours, clockMs: s.clockMs }
}

/** Ensure an incident is in scope; default to the highest-priority active incident. */
function ensureIncident() {
  const s = useApp.getState()
  if (s.incidentId && isIncidentActive(SNAPSHOT.incidents.find((i) => i.id === s.incidentId)!, s.clockMs)) return s.incidentId
  const top = incidentsInScope(s.clockMs, s.regionId ? { regionId: s.regionId } : {}).find((i) => isIncidentActive(i, s.clockMs))
  if (top) useApp.getState().selectIncident(top.id)
  return top?.id
}

export function startInvestigation(question = 'Investigate the selected incident') {
  const incidentId = ensureIncident()
  if (!incidentId) return undefined
  runner?.cancel()
  const s = useApp.getState()
  const inc = SNAPSHOT.incidents.find((i) => i.id === incidentId)!
  const ss = SNAPSHOT.substations.find((x) => x.id === inc.substationId)!
  const r = new AgentRunner(
    question,
    {
      incidentId,
      substationId: ss.id,
      regionId: ss.regionId,
      budgetSarM: s.budgetSarM,
      demandGrowthPct: s.demandGrowthPct,
      windowHours: s.windowHours,
      clockUtc: toIso(s.clockMs),
      snapshotVersion: SNAPSHOT.version,
    },
    { get: (id) => useApp.getState().runs[id], put: (run) => useApp.getState().putRun(run) },
    { paceMs: s.paceMs, failure: s.failure },
  )
  runner = r
  useApp.getState().setActiveRun(r.runId)
  useApp.getState().selectStep(undefined)
  useApp.getState().pushChat({ id: uid('T'), role: 'run', scope: turnScope(), runId: r.runId })
  void r.start().then((run) => {
    if (run?.state === 'completed' && run.outputs.brief) useApp.getState().saveBrief(run.outputs.brief)
  })
  return r.runId
}

export function cancelInvestigation() {
  runner?.cancel()
}

function chatHistory(): HistoryTurn[] {
  const s = useApp.getState()
  const out: HistoryTurn[] = []
  for (let i = 0; i < s.chat.length - 1; i++) {
    const u = s.chat[i]
    const a = s.chat.slice(i + 1).find((t) => t.role === 'expert' && t.answer)
    if (u.role === 'user' && u.text && a?.answer) out.push({ question: u.text, answer: a.answer.conclusion[s.locale] })
  }
  return out
}

export async function initExpertProvider() {
  const probe = await probeExpertEndpoint()
  if (!probe.configured) return
  setExpertProvider(new RemoteExpertProvider(probe.model, chatHistory))
  useApp.getState().setExpertMode({ kind: 'model', model: probe.model })
}

export async function askExpert(question: string) {
  const q = question.trim()
  if (!q) return
  const st = useApp.getState()
  st.pushChat({ id: uid('T'), role: 'user', text: q, scope: turnScope() })
  st.setExpertBusy(true)
  const turnId = uid('T')
  const streaming = provider.id === 'model'
  if (streaming) st.pushChat({ id: turnId, role: 'expert', stream: { text: '', tools: [] }, scope: turnScope() })
  const latest = st.activeRunId ? st.runs[st.activeRunId] : undefined
  const update = (fn: (cur: NonNullable<ChatTurn['stream']>) => NonNullable<ChatTurn['stream']>) => {
    const cur = useApp.getState().chat.find((t) => t.id === turnId)?.stream ?? { text: '', tools: [] }
    useApp.getState().updateChat(turnId, { stream: fn(cur) })
  }
  const answer = await provider.answer(
    {
      question: q,
      locale: st.locale,
      context: {
        clockMs: st.clockMs,
        window: st.window,
        regionId: st.regionId,
        substationId: st.substationId,
        incidentId: st.incidentId,
        budgetSarM: st.budgetSarM,
        windowHours: st.windowHours,
        demandGrowthPct: st.demandGrowthPct,
      },
      previous: st.expertMemory,
      latestRun: latest && latest.state === 'completed' ? latest : undefined,
    },
    streaming
      ? {
          onToken: (t) => update((c) => ({ ...c, text: c.text + t })),
          onReset: () => update((c) => ({ ...c, text: '' })),
          onTool: (name, step, state) => {
            if (state === 'running') update((c) => ({ ...c, tools: [...c.tools, name] }))
            if (step) useApp.getState().setLiveStep(step, state === 'running')
          },
        }
      : undefined,
  )
  if (!streaming) await new Promise((r) => setTimeout(r, 350))
  const s2 = useApp.getState()
  const patch = answer.scopePatch
  if (patch) {
    if (patch.substationId && patch.substationId !== s2.substationId) s2.selectSubstation(patch.substationId)
    else if (patch.regionId && !s2.regionId && !patch.substationId) s2.selectRegion(patch.regionId)
    if (patch.incidentId && patch.incidentId !== useApp.getState().incidentId) useApp.getState().selectIncident(patch.incidentId)
    if (patch.budgetSarM !== undefined || patch.demandGrowthPct !== undefined) {
      const cur = useApp.getState()
      const next = { budgetSarM: patch.budgetSarM ?? cur.budgetSarM, demandGrowthPct: patch.demandGrowthPct ?? cur.demandGrowthPct }
      if (next.budgetSarM !== cur.budgetSarM || next.demandGrowthPct !== cur.demandGrowthPct) cur.setPlanning(next)
    }
  }
  const after = useApp.getState()
  if (streaming) after.updateChat(turnId, { answer, stream: undefined, scope: turnScope(), runId: after.activeRunId })
  else after.pushChat({ id: turnId, role: 'expert', answer, scope: turnScope(), runId: after.activeRunId })
  useApp.setState({ liveSteps: [] })
  after.setExpertMemory(answer.memory)
  after.setExpertBusy(false)
  if (answer.intent === 'brief' && !(latest && latest.state === 'completed' && latest.outputs.brief)) startInvestigation(q)
}

export function performExpertAction(a: ExpertAction) {
  const s = useApp.getState()
  switch (a.kind) {
    case 'run_investigation':
      startInvestigation()
      break
    case 'open_substation':
      s.selectSubstation(a.substationId)
      go('/outages')
      break
    case 'open_planning':
      if (a.budgetSarM !== undefined || a.demandGrowthPct !== undefined) s.setPlanning({ budgetSarM: a.budgetSarM ?? s.budgetSarM, demandGrowthPct: a.demandGrowthPct ?? s.demandGrowthPct })
      ensureIncident()
      go('/planning')
      break
    case 'open_brief':
      go('/briefs')
      break
    case 'focus_region':
      s.selectRegion(a.regionId)
      break
    case 'open_architecture':
      go('/architecture')
      if (a.trace) setTimeout(() => useApp.getState().requestArchTrace('incident'), 600)
      break
    case 'simulate_second_trip':
      go('/planning')
      useApp.getState().setWhatIf({ secondTrip: true })
      setTimeout(() => document.querySelector('[data-testid=whatif-card]')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 400)
      break
  }
}

export function assignForReview(input: { action: Bilingual; owner: string; dueHours: number; runId?: string; incidentId?: string; briefId?: string }) {
  const s = useApp.getState()
  const a: ExecutiveAction = {
    id: `ACT-${String(s.actions.length + 1).padStart(3, '0')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    owner: input.owner,
    action: input.action,
    dueUtc: toIso(s.clockMs + input.dueHours * HOUR),
    status: 'open',
    createdUtc: toIso(s.clockMs),
    runId: input.runId,
    incidentId: input.incidentId,
    briefId: input.briefId,
  }
  s.addAction(a)
  s.showToast(L(`Action ${a.id} recorded for operational review`, `تم تسجيل الإجراء ${a.id} للمراجعة التشغيلية`))
  return a
}
