import { DATA_VERSION } from '../data/aviation/master'
import { HOUR, toIso } from '../domain/time'
import type { Bilingual, ExecutiveAction, OrgId } from '../domain/types'
import { answerReport, classify, LocalExpertProvider, type ExpertAction, type ExpertProvider } from '../services/expert'
import { planTeam } from '../services/team'
import { bestExpertFor } from '../services/routing'
import { expertById } from '../features/experts/catalog'
import { AgentRunner, type RunOptions } from '../services/orchestrator'
import { probeExpertEndpoint, RemoteExpertProvider, type HistoryTurn } from '../services/remoteExpert'
import { allTurns, useApp, type ChatTurn, type TurnScope } from './store'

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
  return { airportId: s.airportId, clockMs: s.clockMs, scenarioId: s.scenarioId }
}

function createRunner(question: string, extra: Pick<RunOptions, 'steps' | 'quick'> = {}) {
  const s = useApp.getState()
  return new AgentRunner(
    question,
    { airportId: s.airportId ?? 'JED', scenarioId: s.scenarioId, clockUtc: toIso(s.clockMs), snapshotVersion: DATA_VERSION },
    { get: (id) => useApp.getState().runs[id], put: (run) => useApp.getState().putRun(run) },
    { paceMs: s.paceMs, failure: extra.steps ? undefined : s.failure, ...extra },
  )
}

/** Runs the full specialist team on the Hajj readiness question and saves the resulting action plan. */
export function startInvestigation(question = 'Assess national Hajj readiness and prepare a coordinated plan') {
  const r = createRunner(question)
  runner?.cancel()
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
  const expert = expertById(st.expertId)
  st.pushChat({ id: uid('T'), role: 'user', text: q, scope: turnScope(), expertId: expert.id })
  st.setExpertBusy(true)
  const turnId = uid('T')
  // Today's report is answered from its own table: no specialist run and no model.
  const report = st.view === 'report'
  const intent = report ? 'unknown' : classify(q, st.expertMemory)
  const planned = planTeam(intent, expert, st.expertMemory, q)
  const plan = report ? { ...planned, steps: [], full: false, inScope: true } : planned

  if (!plan.inScope) {
    const lead = bestExpertFor(plan.intent, q, expert.id, st.expertMemory)
    st.pushChat({
      id: turnId,
      role: 'expert',
      expertId: expert.id,
      scope: turnScope(),
      answer: {
        intent: plan.intent,
        conclusion: L(
          `That question is outside my focus. ${lead.persona.en}, our ${lead.name.en}, works on exactly this and can answer it.`,
          `هذا السؤال خارج نطاق تركيزي. هذا من اختصاص ${lead.persona.ar}، ${lead.name.ar}، ويمكن الإجابة عنه هناك.`,
        ),
        points: [],
        metrics: [],
        actions: [{ kind: 'handoff', expertId: lead.id, question: q, label: L(`Ask ${lead.persona.en}, ${lead.name.en}`, `اسأل ${lead.persona.ar}، ${lead.name.ar}`) }],
        basis: L(`${expert.name.en} · scope check`, `${expert.name.ar} · فحص النطاق`),
        memory: st.expertMemory ?? { intent: plan.intent },
        source: 'local',
      },
    })
    st.setExpertBusy(false)
    return
  }

  const streaming = provider.id === 'model' && !report
  let latest = st.activeRunId ? st.runs[st.activeRunId] : undefined
  const runTeam = plan.steps.length > 0 && (!streaming || plan.full)
  if (runTeam) {
    const r = createRunner(q, { steps: plan.steps, quick: !plan.full })
    if (plan.full) {
      runner?.cancel()
      runner = r
      useApp.getState().setActiveRun(r.runId)
    }
    useApp.getState().pushChat({ id: turnId, role: 'expert', expertId: expert.id, scope: turnScope(), pending: true, team: { steps: plan.steps, runId: r.runId, full: plan.full } })
    const run = await r.start()
    if (plan.full && run) {
      latest = run
      if (run.state === 'completed' && run.outputs.brief) useApp.getState().saveBrief(run.outputs.brief)
    }
  }
  const exists = () => allTurns(useApp.getState()).some((t) => t.id === turnId)
  if (streaming) {
    if (exists()) useApp.getState().updateChat(turnId, { stream: { text: '', tools: [] } })
    else useApp.getState().pushChat({ id: turnId, role: 'expert', expertId: expert.id, stream: { text: '', tools: [] }, team: { steps: [] }, scope: turnScope() })
  }
  const update = (fn: (cur: NonNullable<ChatTurn['stream']>) => NonNullable<ChatTurn['stream']>) => {
    const cur = allTurns(useApp.getState()).find((t) => t.id === turnId)?.stream ?? { text: '', tools: [] }
    useApp.getState().updateChat(turnId, { stream: fn(cur) })
  }
  const s1 = useApp.getState()
  const ask = report ? async (req: Parameters<ExpertProvider['answer']>[0]) => answerReport(req) : provider.answer.bind(provider)
  const answer = await ask(
    {
      question: q,
      locale: s1.locale,
      context: { clockMs: s1.clockMs, airportId: s1.airportId, scenarioId: s1.scenarioId, levers: s1.levers },
      previous: s1.expertMemory,
      expertId: s1.expertId,
      turn: s1.chat.filter((t) => t.role === 'user').length,
      latestRun: latest && latest.state === 'completed' ? latest : undefined,
    },
    streaming
      ? {
          onToken: (t) => update((c) => ({ ...c, text: c.text + t })),
          onReset: () => update((c) => ({ ...c, text: '' })),
          onTool: (name, step, state) => {
            if (state === 'running') update((c) => ({ ...c, tools: [...c.tools, name] }))
            if (!step) return
            useApp.getState().setLiveStep(step, state === 'running')
            const turn = allTurns(useApp.getState()).find((t) => t.id === turnId)
            const team = turn?.team ?? { steps: [] }
            if (!team.runId && !team.steps.includes(step)) useApp.getState().updateChat(turnId, { team: { ...team, steps: [...team.steps, step] } })
          },
        }
      : undefined,
  )
  if (!streaming && !runTeam) await new Promise((r) => setTimeout(r, 350))
  const s2 = useApp.getState()
  const patch = answer.scopePatch
  if (patch?.airportId && patch.airportId !== s2.airportId) s2.selectAirport(patch.airportId, { fly: true })
  if (patch?.levers) s2.setLevers(patch.levers)
  const after = useApp.getState()
  if (exists()) after.updateChat(turnId, { answer, stream: undefined, pending: false, scope: turnScope(), runId: after.activeRunId })
  else after.pushChat({ id: turnId, role: 'expert', expertId: expert.id, answer, scope: turnScope(), runId: after.activeRunId })
  useApp.setState({ liveSteps: [] })
  after.setExpertMemory(answer.memory, expert.id)
  after.setExpertBusy(false)
}

export function chooseExpert(id: string) {
  useApp.getState().setExpertId(id)
  go(`/experts/${id}/chat`)
}

export function performExpertAction(a: ExpertAction) {
  const s = useApp.getState()
  switch (a.kind) {
    case 'run_investigation':
      startInvestigation()
      break
    case 'open_airport':
      s.selectAirport(a.airportId, { fly: true })
      s.openAirport(a.airportId)
      go('/overview')
      break
    case 'open_simulator':
      if (a.scenarioId) s.setScenario(a.scenarioId, { ...useApp.getState().levers, ...(a.levers ?? {}) })
      else if (a.levers) s.setLevers(a.levers)
      go('/simulator')
      break
    case 'open_page':
      go(a.path)
      break
    case 'open_architecture':
      go('/architecture')
      if (a.trace) setTimeout(() => useApp.getState().requestArchTrace(), 600)
      break
    case 'ask':
      void askExpert(a.question[useApp.getState().locale])
      break
    case 'handoff': {
      const from = expertById(s.expertId)
      chooseExpert(a.expertId)
      useApp.getState().pushChat({
        id: uid('T'),
        role: 'note',
        expertId: a.expertId,
        scope: turnScope(),
        note: L(`Handed over from ${from.persona.en}, ${from.name.en}`, `محوّل من ${from.persona.ar}، ${from.name.ar}`),
      })
      setTimeout(() => void askExpert(a.question), 300)
      break
    }
  }
}

/** Records an action for human review. The platform recommends; people approve. */
export function assignForReview(input: { action: Bilingual; owner: OrgId; dueHours: number; runId?: string; briefId?: string }) {
  const s = useApp.getState()
  const a: ExecutiveAction = {
    id: `ACT-${String(s.actions.length + 1).padStart(3, '0')}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    owner: input.owner,
    action: input.action,
    dueUtc: toIso(s.clockMs + input.dueHours * HOUR),
    status: 'open',
    createdUtc: toIso(s.clockMs),
    runId: input.runId,
    briefId: input.briefId,
  }
  s.addAction(a)
  s.showToast(L(`Action ${a.id} sent for approval`, `أُرسل الإجراء ${a.id} للاعتماد`))
  return a
}
