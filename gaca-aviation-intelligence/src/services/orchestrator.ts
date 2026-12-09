import type { AgentRun, AgentStepId, Bilingual, RunEvent, RunScope, StepRun, ToolOutputs } from '../domain/types'
import { optimize, SCENARIO_LABEL } from '../domain/models/hajjModel'
import { orgById } from '../data/aviation/master'
import {
  assessAirportPressure,
  assessCargo,
  assessMobility,
  assessReadiness,
  buildActionPlan,
  forecastRisk,
  getSituationContext,
  n0,
  pct,
  studyInterventions,
  validatePlan,
  type ToolResult,
  type ValidationResult,
} from './tools'

/**
 * The agent team. An orchestrator scopes the question and dispatches four domain specialists in parallel
 * (airports, SAR and MoTLS mobility, SAL cargo, Matarat readiness). Their results feed the predictive-risk agent,
 * then the decision-simulation agent, a governance check and the briefing agent. Each step calls a real tool on
 * the synthetic data; pacing only makes the work visible.
 */

export const STEP_ORDER: AgentStepId[] = ['orchestrator', 'airports', 'mobility', 'cargo', 'readiness', 'forecast', 'simulation', 'validation', 'briefing']

export const STEP_DEPS: Record<AgentStepId, AgentStepId[]> = {
  orchestrator: [],
  airports: ['orchestrator'],
  mobility: ['orchestrator'],
  cargo: ['orchestrator'],
  readiness: ['orchestrator'],
  forecast: ['airports', 'mobility', 'cargo', 'readiness'],
  simulation: ['forecast'],
  validation: ['simulation'],
  briefing: ['validation'],
}

export const STEP_TOOL: Record<AgentStepId, string> = {
  orchestrator: 'get_situation_context',
  airports: 'assess_airport_pressure',
  mobility: 'assess_rail_and_ground_mobility',
  cargo: 'assess_cargo_and_ground_handling',
  readiness: 'assess_infrastructure_readiness',
  forecast: 'forecast_cross_entity_risk',
  simulation: 'simulate_interventions',
  validation: 'validate_plan',
  briefing: 'build_action_plan',
}

/** Which organisation's data each specialist reads. */
export const STEP_ORG: Record<AgentStepId, string> = {
  orchestrator: 'GACA',
  airports: 'Airports',
  mobility: 'SAR · MoTLS',
  cargo: 'SAL',
  readiness: 'Matarat',
  forecast: 'GACA · ML',
  simulation: 'GACA · ML',
  validation: 'GACA',
  briefing: 'GACA',
}

export const STEP_SECONDS: Record<AgentStepId, number> = {
  orchestrator: 2.5,
  airports: 4,
  mobility: 4.5,
  cargo: 3.5,
  readiness: 3.5,
  forecast: 4,
  simulation: 5,
  validation: 3,
  briefing: 3.5,
}

export const CRITICAL_PATH_SECONDS = (() => {
  const memo = new Map<AgentStepId, number>()
  const finish = (id: AgentStepId): number => {
    if (!memo.has(id)) memo.set(id, STEP_SECONDS[id] + Math.max(0, ...STEP_DEPS[id].map(finish)))
    return memo.get(id)!
  }
  return Math.max(...STEP_ORDER.map(finish))
})()

export function runEstimateSeconds(run: Pick<AgentRun, 'steps' | 'quick'>) {
  const memo = new Map<AgentStepId, number>()
  const finish = (st: AgentRun['steps'][number]): number => {
    if (!memo.has(st.id)) memo.set(st.id, STEP_SECONDS[st.id] + Math.max(0, ...st.dependsOn.map((d) => finish(run.steps.find((x) => x.id === d)!))))
    return memo.get(st.id)!
  }
  return Math.max(0, ...run.steps.map(finish)) * (run.quick ? QUICK_FACTOR : 1)
}

const A = (en: string, ar: string): Bilingual => ({ en, ar })
export const STEP_ACTIVITIES: Record<AgentStepId, Bilingual[]> = {
  orchestrator: [A('Reading the question and the national picture', 'قراءة السؤال والصورة الوطنية'), A('Comparing today’s report with the 7-day outlook', 'مقارنة تقرير اليوم بتوقعات 7 أيام'), A('Dispatching four domain specialists', 'توزيع المهام على أربعة مختصين')],
  airports: [A('Reading flight schedules and seat loads', 'قراءة جداول الرحلات وأحمال المقاعد'), A('Projecting hourly demand at Jeddah', 'إسقاط الطلب كل ساعة في جدة'), A('Running the processing queue model', 'تشغيل نموذج طوابير المعالجة')],
  mobility: [A('Reading Haramain seat inventory at the airport station', 'قراءة مخزون مقاعد قطار الحرمين في محطة المطار'), A('Matching arrivals to onward rail and bus demand', 'مطابقة القادمين مع الطلب على القطار والحافلات'), A('Checking the MoTLS bus dispatch plan', 'فحص خطة تشغيل الحافلات لدى وزارة النقل')],
  cargo: [A('Reading SAL air waybills for Jeddah', 'قراءة بوالص شحن سال لجدة'), A('Loading shared ground equipment by hour', 'تحميل المعدات الأرضية المشتركة لكل ساعة'), A('Flagging overlap with baggage peaks', 'تحديد التداخل مع ذروة الأمتعة')],
  readiness: [A('Reading Matarat maintenance windows', 'قراءة نوافذ صيانة مطارات'), A('Separating deferrable from safety-critical works', 'فصل الأعمال القابلة للتأجيل عن الحرجة للسلامة'), A('Checking capital projects in the window', 'فحص المشاريع الرأسمالية في النافذة')],
  forecast: [A('Scoring seven risk factors per airport', 'احتساب سبعة عوامل خطر لكل مطار'), A('Computing the P10–P90 demand band', 'حساب نطاق الطلب P10–P90'), A('Ranking airports by emerging risk', 'ترتيب المطارات حسب الخطر الناشئ')],
  simulation: [A('Simulating no intervention', 'محاكاة عدم التدخل'), A('Simulating airport-only and rail-only responses', 'محاكاة استجابة المطار فقط والقطار فقط'), A('Searching feasible coordinated packages', 'البحث في الحزم المنسقة الممكنة')],
  validation: [A('Checking each lever against its constraints', 'فحص كل رافعة مقابل قيودها'), A('Checking lead times against the breach', 'مقارنة المهل بموعد التجاوز'), A('Listing approvals required', 'حصر الموافقات المطلوبة')],
  briefing: [A('Drafting the Arabic action plan', 'صياغة خطة العمل بالعربية'), A('Drafting the English action plan', 'صياغة خطة العمل بالإنجليزية'), A('Attaching evidence and KPIs', 'إرفاق الأدلة ومؤشرات الأداء')],
}

export interface FailureInjection {
  stepId: AgentStepId
  mode: 'transient' | 'permanent'
}

export interface RunOptions {
  /** Base pacing per step in ms; 0 for immediate execution. */
  paceMs: number
  failure?: FailureInjection
  now?: () => number
  /** Run only these specialists; dependencies outside the set are dropped. */
  steps?: AgentStepId[]
  /** Shorter pacing for a focused question. */
  quick?: boolean
}

export const QUICK_FACTOR = 0.4

export interface RunSink {
  get(runId: string): AgentRun | undefined
  put(run: AgentRun): void
}

const L = (en: string, ar: string): Bilingual => ({ en, ar })
const sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms))
let runSeq = 0

export function newRunId() {
  runSeq += 1
  return `RUN-${Date.now().toString(36).toUpperCase().slice(-5)}${String(runSeq).padStart(2, '0')}`
}

function clone(run: AgentRun): AgentRun {
  return { ...run, steps: run.steps.map((s) => ({ ...s, toolCalls: [...s.toolCalls] })), events: [...run.events], outputs: { ...run.outputs } }
}


const STEP_LABEL: Record<AgentStepId, Bilingual> = {
  orchestrator: L('Executive Orchestrator', 'المنسق التنفيذي'),
  airports: L('Airport Operations', 'عمليات المطارات'),
  mobility: L('Rail & Ground Mobility', 'التنقل بالقطار والنقل البري'),
  cargo: L('Cargo & Logistics', 'الشحن والخدمات اللوجستية'),
  readiness: L('Infrastructure Readiness', 'جاهزية البنية التحتية'),
  forecast: L('Predictive Risk', 'المخاطر التنبؤية'),
  simulation: L('Decision Simulation', 'محاكاة القرار'),
  validation: L('Governance & Validation', 'الحوكمة والتحقق'),
  briefing: L('Executive Briefing', 'الإحاطة التنفيذية'),
}
export const stepLabel = (id: AgentStepId) => STEP_LABEL[id]


export class AgentRunner {
  readonly runId: string
  private sink: RunSink
  private opts: RunOptions
  private attemptsFailed = new Set<AgentStepId>()
  private now: () => number

  constructor(question: string, scope: RunScope, sink: RunSink, opts: RunOptions, runId = newRunId()) {
    this.runId = runId
    this.sink = sink
    this.opts = opts
    this.now = opts.now ?? Date.now
    const only = opts.steps ? STEP_ORDER.filter((id) => id === 'orchestrator' || opts.steps!.includes(id)) : STEP_ORDER
    const steps: StepRun[] = only.map((id) => ({ id, state: 'queued', dependsOn: nearestDeps(id, only), attempts: 0, toolCalls: [], assumptions: [] }))
    const run: AgentRun = { id: runId, question, scope, state: 'running', startedAtMs: this.now(), steps, events: [], outputs: {}, quick: opts.quick || undefined }
    sink.put(run)
    this.emit({ type: 'run.started', message: L(`Investigation started: ${question}`, `بدء التحقيق: ${question}`) })
  }

  private run() {
    return this.sink.get(this.runId)
  }

  /** Late-result guard: only a run still in the running state may accept results. */
  private alive() {
    return this.run()?.state === 'running'
  }

  private mutate(fn: (r: AgentRun) => void) {
    const cur = this.run()
    if (!cur) return
    const next = clone(cur)
    fn(next)
    this.sink.put(next)
  }

  private emit(e: Omit<RunEvent, 'atMs'>) {
    this.mutate((r) => r.events.push({ ...e, atMs: this.now() }))
  }

  private setStep(id: AgentStepId, patch: Partial<StepRun>) {
    this.mutate((r) => {
      r.steps = r.steps.map((s) => (s.id === id ? { ...s, ...patch } : s))
    })
  }

  private step(id: AgentStepId) {
    return this.run()!.steps.find((s) => s.id === id)!
  }

  async start(): Promise<AgentRun | undefined> {
    await this.exec('orchestrator')
    return this.run()
  }

  cancel() {
    if (!this.alive()) return
    this.mutate((r) => {
      r.state = 'cancelled'
      r.finishedAtMs = this.now()
      r.steps = r.steps.map((s) => (s.state === 'queued' || s.state === 'running' ? { ...s, state: 'cancelled', note: L('Cancelled by user', 'أُلغي من المستخدم') } : s))
      r.events.push({ type: 'run.cancelled', atMs: this.now(), message: L('Run cancelled; partial results retained', 'أُلغي التشغيل؛ تم الاحتفاظ بالنتائج الجزئية') })
    })
  }

  private toolFor(id: AgentStepId): () => ToolResult<unknown> {
    const run = this.run()!
    const scope = run.scope
    switch (id) {
      case 'orchestrator':
        return () => getSituationContext(scope, run.question)
      case 'airports':
        return () => assessAirportPressure(scope)
      case 'mobility':
        return () => assessMobility()
      case 'cargo':
        return () => assessCargo()
      case 'readiness':
        return () => assessReadiness()
      case 'forecast':
        return () => forecastRisk()
      case 'simulation':
        return () => studyInterventions()
      case 'validation':
        return () => validatePlan(optimize().levers)
      case 'briefing':
        return () => buildActionPlan(this.runId, scope.clockUtc)
    }
  }

  private async exec(id: AgentStepId): Promise<void> {
    if (!this.alive()) return
    const startedAt = this.now()
    this.setStep(id, { state: 'running', startedAtMs: startedAt })
    this.emit({ type: 'step.started', stepId: id, message: L(`${STEP_LABEL[id].en} started`, `بدأ ${STEP_LABEL[id].ar}`) })

    for (let attempt = 1; attempt <= 2; attempt++) {
      const callStart = this.now()
      this.setStep(id, { attempts: attempt })
      const delay = this.opts.paceMs * STEP_SECONDS[id] * (this.opts.quick ? QUICK_FACTOR : 1)
      let result: ToolResult<unknown> | undefined
      let error: Bilingual | undefined
      try {
        const f = this.opts.failure
        if (f && f.stepId === id && (f.mode === 'permanent' || !this.attemptsFailed.has(id))) {
          this.attemptsFailed.add(id)
          if (delay) await sleep(delay * 0.6)
          throw new Error(f.mode === 'permanent' ? 'Data source unavailable for this table' : 'Timed out reading lakehouse partition')
        }
        const fn = this.toolFor(id)
        const [r] = await Promise.all([Promise.resolve().then(fn), delay ? this.paced(id, delay) : Promise.resolve()])
        result = r
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e)
        error = L(msg, msg === 'Data source unavailable for this table' ? 'مصدر البيانات غير متاح لهذا الجدول' : 'انتهت مهلة قراءة جزء من المستودع')
      }
      if (!this.alive()) return

      if (result) {
        this.mutate((r) => {
          r.steps = r.steps.map((s) =>
            s.id === id
              ? {
                  ...s,
                  state: 'completed',
                  activity: undefined,
                  finishedAtMs: this.now(),
                  toolCalls: [...s.toolCalls, { tool: STEP_TOOL[id], startedAtMs: callStart, finishedAtMs: this.now(), attempt, inputs: result!.inputs, findings: result!.findings, evidenceRefs: result!.evidenceRefs }],
                  summary: summarise(id, result!.data),
                  assumptions: assumptionsFor(id),
                }
              : s,
          )
          ;(r.outputs as Record<string, unknown>)[outputKey(id)] = result!.data
          r.events.push({ type: 'tool.completed', atMs: this.now(), stepId: id, message: L(`${STEP_TOOL[id]} completed`, `اكتملت أداة ${STEP_TOOL[id]}`) })
        })
        await this.afterComplete(id)
        return
      }

      this.mutate((r) => {
        r.steps = r.steps.map((s) =>
          s.id === id ? { ...s, toolCalls: [...s.toolCalls, { tool: STEP_TOOL[id], startedAtMs: callStart, finishedAtMs: this.now(), attempt, inputs: [], findings: [], evidenceRefs: [], error }] } : s,
        )
      })
      if (attempt === 1 && this.opts.failure?.mode === 'transient') {
        this.emit({ type: 'step.retrying', stepId: id, message: L(`${STEP_LABEL[id].en}: retrying after transient error`, `${STEP_LABEL[id].ar}: إعادة المحاولة بعد خطأ مؤقت`) })
        continue
      }
      this.fail(id, error!)
      return
    }
  }

  /** Wait `total` ms while announcing each activity phase of the step. */
  private async paced(id: AgentStepId, total: number) {
    const phases = STEP_ACTIVITIES[id]
    for (const activity of phases) {
      if (!this.alive()) return
      this.mutate((r) => {
        r.steps = r.steps.map((s) => (s.id === id ? { ...s, activity } : s))
        r.events.push({ type: 'step.progress', atMs: this.now(), stepId: id, message: activity })
      })
      await sleep(total / phases.length)
    }
  }

  private fail(id: AgentStepId, error: Bilingual) {
    const blocked = descendants(id)
    this.mutate((r) => {
      r.steps = r.steps.map((s) => {
        if (s.id === id) return { ...s, state: 'failed', finishedAtMs: this.now(), error }
        if (blocked.includes(s.id) && s.state === 'queued') return { ...s, state: 'cancelled', note: L(`Not run: depends on ${STEP_LABEL[id].en}`, `لم يُنفذ: يعتمد على ${STEP_LABEL[id].ar}`) }
        return s
      })
      r.events.push({ type: 'step.failed', atMs: this.now(), stepId: id, message: L(`${STEP_LABEL[id].en} failed: ${error.en}`, `فشل ${STEP_LABEL[id].ar}: ${error.ar}`) })
      for (const b of blocked) r.events.push({ type: 'step.blocked', atMs: this.now(), stepId: b, message: L(`${STEP_LABEL[b].en} blocked`, `تم حظر ${STEP_LABEL[b].ar}`) })
      r.events.push({ type: 'recommendation.withheld', atMs: this.now(), message: L('Recommendation withheld: required evidence is missing', 'حُجبت التوصية: الأدلة المطلوبة غير مكتملة') })
    })
    this.maybeFinish()
  }

  private async afterComplete(id: AgentStepId) {
    if (id === 'validation') {
      const out = this.run()!.outputs as ToolOutputs
      if (out.validation.passed) {
        this.mutate((r) => {
          r.recommendation = buildRecommendation(out.validation)
          r.events.push({ type: 'recommendation.ready', atMs: this.now(), stepId: id, message: L('Coordinated package validated and ready', 'الحزمة المنسقة جاهزة بعد التحقق') })
        })
      } else {
        this.emit({ type: 'recommendation.withheld', stepId: id, message: L('Recommendation withheld: validation failed', 'حُجبت التوصية: فشل التحقق') })
      }
    }
    const steps = this.run()!.steps
    const ready = steps
      .filter((st) => st.state === 'queued' && st.dependsOn.includes(id) && st.dependsOn.every((d) => this.step(d).state === 'completed'))
      .map((st) => st.id)
    if (ready.length === 0) {
      this.maybeFinish()
      return
    }
    await Promise.all(ready.map((s) => this.exec(s)))
  }

  private maybeFinish() {
    const r = this.run()
    if (!r || r.state !== 'running') return
    if (r.steps.some((s) => s.state === 'running' || (s.state === 'queued' && !r.steps.some((x) => x.state === 'failed')))) return
    const failed = r.steps.some((s) => s.state === 'failed')
    this.mutate((x) => {
      x.state = failed ? 'failed' : 'completed'
      x.finishedAtMs = this.now()
      x.events.push({ type: 'run.completed', atMs: this.now(), message: failed ? L('Run finished with failures', 'انتهى التشغيل مع إخفاقات') : L('Run completed', 'اكتمل التشغيل') })
    })
  }
}

/** Mark a run stale because its scope no longer matches the workspace. */
export function markStale(run: AgentRun, reason: Bilingual, now = Date.now()): AgentRun {
  if (run.state === 'stale' || run.state === 'cancelled') return run
  return {
    ...run,
    state: 'stale',
    finishedAtMs: run.finishedAtMs ?? now,
    steps: run.steps.map((s) => (s.state === 'completed' || s.state === 'failed' ? { ...s, state: 'stale' as const, note: reason } : s.state === 'running' || s.state === 'queued' ? { ...s, state: 'stale' as const, note: reason } : s)),
    events: [...run.events, { type: 'run.stale', atMs: now, message: reason }],
  }
}

/** Closest ancestors of `id` that are part of the run, so a subset keeps a valid order. */
function nearestDeps(id: AgentStepId, only: AgentStepId[]): AgentStepId[] {
  const out = new Set<AgentStepId>()
  const visit = (x: AgentStepId) => {
    for (const d of STEP_DEPS[x]) only.includes(d) ? out.add(d) : visit(d)
  }
  visit(id)
  return [...out]
}

export function descendants(id: AgentStepId): AgentStepId[] {
  const out = new Set<AgentStepId>()
  const visit = (x: AgentStepId) => {
    for (const s of STEP_ORDER) if (STEP_DEPS[s].includes(x) && !out.has(s)) { out.add(s); visit(s) }
  }
  visit(id)
  return [...out]
}

function outputKey(id: AgentStepId): keyof ToolOutputs {
  return ({ orchestrator: 'context', airports: 'airports', mobility: 'mobility', cargo: 'cargo', readiness: 'readiness', forecast: 'forecast', simulation: 'simulation', validation: 'validation', briefing: 'brief' } as const)[id]
}

function summarise(id: AgentStepId, data: unknown): Bilingual {
  switch (id) {
    case 'orchestrator': {
      const c = data as ToolOutputs['context']
      return L(`Today's delays lead at ${c.conventionalTop}; the 7-day risk leads at ${c.predictiveTop}. Four specialists dispatched in parallel.`, `يتصدر ${c.conventionalTop} تأخيرات اليوم؛ ويتصدر ${c.predictiveTop} مخاطر الأيام السبعة. توزيع المهام على أربعة مختصين بالتوازي.`)
    }
    case 'airports': {
      const a = data as ToolOutputs['airports']
      return L(`Jeddah peaks at ${pct(a.peakUtilisation)} of declared capacity (gap ${n0(a.peakGap)}/day); waits pass 60 min in about ${a.firstBreachInHours} h.`, `تبلغ جدة ذروة ${pct(a.peakUtilisation)} من الطاقة المعلنة (فجوة ${n0(a.peakGap)}/يوم)؛ ويتجاوز الانتظار 60 دقيقة خلال نحو ${a.firstBreachInHours} ساعة.`)
    }
    case 'mobility': {
      const m = data as ToolOutputs['mobility']
      return L(`Rail short by ${n0(m.railGapPeak)} seats and buses by ${n0(m.busGapPeak)} seats on the peak day; onward waits reach ${m.maxOnwardWaitMin} min.`, `نقص القطار ${n0(m.railGapPeak)} مقعد والحافلات ${n0(m.busGapPeak)} مقعد في يوم الذروة؛ ويصل انتظار النقل إلى ${m.maxOnwardWaitMin} دقيقة.`)
    }
    case 'cargo': {
      const c = data as ToolOutputs['cargo']
      return L(`SAL cargo peaks at ${n0(c.peakCargoT)} t/day; shared ground equipment reaches ${pct(c.peakGseUtil)} at the busiest hour.`, `يبلغ شحن سال ذروة ${n0(c.peakCargoT)} طن/يوم؛ وتصل المعدات المشتركة إلى ${pct(c.peakGseUtil)} في ساعة الذروة.`)
    }
    case 'readiness': {
      const r = data as ToolOutputs['readiness']
      return L(`${r.works.length} planned works remove capacity in the window; ${n0(r.deferrableLoss)} passengers/day can be recovered by deferral.`, `${r.works.length} أعمال مخططة تخفض الطاقة في النافذة؛ ويمكن استعادة ${n0(r.deferrableLoss)} مسافر/يوم بالتأجيل.`)
    }
    case 'forecast': {
      const f = data as ToolOutputs['forecast']
      return L(`${f.top.airportId} scores ${f.top.score}/100 with ${f.top.entities.length} organisations contributing; ${f.conventionalTop.airportId} leads today's delays but scores ${f.conventionalTop.score}.`, `يسجل ${f.top.airportId} ${f.top.score}/100 بمساهمة ${f.top.entities.length} جهات؛ ويتصدر ${f.conventionalTop.airportId} تأخيرات اليوم لكنه يسجل ${f.conventionalTop.score}.`)
    }
    case 'simulation': {
      const s = data as ToolOutputs['simulation']
      const o = s.scenarios.find((x) => x.id === 'optimized')!.result
      return L(`${s.scenarios.length} scenarios compared; the optimised package (${n0(s.evaluated)} searched) holds waits at ${o.maxWaitMin} min for SAR ${o.costSarM}M.`, `قورنت ${s.scenarios.length} سيناريوهات؛ الحزمة المحسنة (بحث ${n0(s.evaluated)}) تبقي الانتظار عند ${o.maxWaitMin} دقيقة بتكلفة ${o.costSarM} مليون ريال.`)
    }
    case 'validation': {
      const v = data as ValidationResult
      return v.passed ? L(`All ${v.checks.length} checks passed; ${v.approvals.length} approvals needed from ${new Set(v.approvals.map((a) => a.owner)).size} organisations.`, `اجتازت جميع الفحوص (${v.checks.length})؛ تلزم ${v.approvals.length} موافقات من ${new Set(v.approvals.map((a) => a.owner)).size} جهات.`) : L(`${v.checks.filter((c) => !c.ok).length} check(s) failed; recommendation withheld.`, `فشل ${v.checks.filter((c) => !c.ok).length} فحص؛ حُجبت التوصية.`)
    }
    case 'briefing': {
      const b = data as ToolOutputs['brief']
      return L(`Action plan ${b.id} drafted in Arabic and English with ${b.actions.length} measures.`, `تمت صياغة خطة العمل ${b.id} بالعربية والإنجليزية مع ${b.actions.length} إجراءات.`)
    }
  }
}

function assumptionsFor(id: AgentStepId): Bilingual[] {
  if (id === 'forecast') return [L('The risk score is a transparent weighted sum for prioritisation, not a probability', 'مؤشر الخطر مجموع مرجح شفاف لتحديد الأولويات وليس احتمالاً')]
  if (id === 'simulation') return [L('Coefficients are planning assumptions on synthetic data', 'المعاملات افتراضات تخطيطية على بيانات مصطنعة')]
  if (id === 'airports') return [L('Demand = scheduled seats × forecast load factor', 'الطلب = المقاعد المجدولة × معامل الإشغال المتوقع')]
  return []
}

function buildRecommendation(v: ValidationResult) {
  const o = optimize()
  const owners = [...new Set(v.approvals.map((a) => a.owner))]
  return {
    headline: L(`${SCENARIO_LABEL.optimized.en}: waits held at ${o.result.maxWaitMin} min for SAR ${o.result.costSarM}M`, `${SCENARIO_LABEL.optimized.ar}: الانتظار عند ${o.result.maxWaitMin} دقيقة بتكلفة ${o.result.costSarM} مليون ريال`),
    narrative: L(v.approvals.map((a) => a.lever.en).join(' · '), v.approvals.map((a) => a.lever.ar).join(' · ')),
    alternatives: [L('Airport-only and rail-only responses each leave the other bottleneck in place', 'استجابة المطار فقط أو القطار فقط تترك عنق الزجاجة الآخر قائماً')],
    unresolved: [...v.warnings, L(`Approvals: ${owners.map((x) => orgById(x).short.en).join(', ')}`, `الموافقات: ${owners.map((x) => orgById(x).short.ar).join('، ')}`)],
  }
}
