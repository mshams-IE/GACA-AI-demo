import { cityOf, storyFacts } from '../../domain/facts'
import { scenarioLevers, type ScenarioId } from '../../domain/models/hajjModel'
import { formatShortDate, toMs } from '../../domain/time'
import type { Bilingual } from '../../domain/types'
import { askExpert, assignForReview, go, startInvestigation } from '../../app/controllers'
import { DEFAULT_CLOCK, useApp, type StrategyTab, type View } from '../../app/store'
import { buildActionPlan } from '../../services/tools'

export type StoryId = 'hajj' | 'vision' | 'cargo' | 'experience'

/** A moment inside a step: what to spotlight and where to scroll, `atMs` after the step starts. */
export interface Cue {
  atMs: number
  spotlight?: string | string[]
  scrollTo?: string
}

export interface StoryStep {
  title: Bilingual
  /** A function when the narration quotes figures: they are read from storyFacts(), never typed in. */
  narration: Bilingual | (() => Bilingual)
  durationMs: number
  enter: () => void
  /** Autoplay waits for this before advancing (up to a watchdog limit). */
  ready?: () => boolean
  playUntilUtc?: string
  /** CSS selector(s) of the element the step talks about, from its start. */
  spotlight?: string | string[]
  scrollTo?: string
  /** Later spotlights and scrolls within the step. */
  cues?: Cue[]
}

export interface Story {
  id: StoryId
  title: Bilingual
  summary: Bilingual
  steps: StoryStep[]
}

export const narrationOf = (s: StoryStep): Bilingual => (typeof s.narration === 'function' ? s.narration() : s.narration)

/** All cues of a step, with its own spotlight and scroll as the first one. */
export function cuesOf(s: StoryStep): Cue[] {
  const first: Cue = { atMs: 0, spotlight: s.spotlight, scrollTo: s.scrollTo }
  return [first, ...(s.cues ?? [])].sort((a, b) => a.atMs - b.atMs)
}

// ---------------------------------------------------------------------------------------------
// Timing. Every delayed action a step schedules goes through `later`, so a step change can cancel
// them all: pressing Next quickly must not let the previous step's timers fire on this one.

let tourScale = 1
/** Multiplier on every duration, cue and delay (tests and `?tour=` run the story faster). */
export const setTourScale = (scale: number) => (tourScale = scale > 0 ? scale : 1)
export const getTourScale = () => tourScale

const timers = new Set<ReturnType<typeof setTimeout>>()
export function later(ms: number, fn: () => void) {
  const id = setTimeout(() => {
    timers.delete(id)
    fn()
  }, ms * tourScale)
  timers.add(id)
}
export function clearStepTimers() {
  for (const id of timers) clearTimeout(id)
  timers.clear()
}

const lang = () => useApp.getState().locale
const ask = (q: Bilingual) => void askExpert(q[lang()])
const n = (v: number) => Math.round(v).toLocaleString('en-US')
const pct = (v: number) => `${Math.round(v * 100)}%`
const city = (id: string) => cityOf(id)
const day = (iso: string): Bilingual => {
  const ms = toMs(`${iso}T09:00:00Z`)
  return { en: formatShortDate(ms, 'en'), ar: formatShortDate(ms, 'ar') }
}

// ---------------------------------------------------------------------------------------------
// Staging. Each step sets the whole state it needs, so it can be entered from any other step,
// backwards included, and leaves nothing of the previous step behind.

interface Stage {
  view?: View
  route?: string
  /** Hours after the simulated now (2 May 2027, 10:00 AST). */
  clockHours?: number
  airport?: string
  scenario?: ScenarioId
  tab?: StrategyTab
}

export function stage(o: Stage) {
  const s = useApp.getState()
  s.setClockPlaying(false)
  s.setAgentExpanded(false)
  s.openAirport(undefined)
  const scenario = o.scenario ?? 'none'
  s.setScenario(scenario, scenarioLevers(scenario))
  s.setStrategyTab(o.tab ?? 'vision')
  const view = o.view ?? 'experts'
  if (s.view !== view) s.setView(view, { keepPresenter: true })
  s.setClock(DEFAULT_CLOCK + (o.clockHours ?? 0) * 3600_000)
  if (o.airport) {
    if (useApp.getState().airportId !== o.airport) useApp.getState().selectAirport(o.airport, { fly: true })
  } else useApp.getState().backToKingdom()
  if (o.route) go(o.route)
}

function openExpert(id: string) {
  useApp.getState().setExpertId(id)
  go(`/experts/${id}/chat`)
}

/** The plan step needs a plan; when it is entered without the investigation, build one directly. */
function ensurePlan() {
  const s = useApp.getState()
  if (!s.briefs.length) s.saveBrief(buildActionPlan().data)
}

const switchScenario = (id: ScenarioId) => useApp.getState().setScenario(id, scenarioLevers(id))

// ---------------------------------------------------------------------------------------------
// Operation Seamless Hajj: the full journey, opening with what today's report shows against
// what the AI sees 72 hours ahead.

export const HAJJ_STORY: StoryStep[] = [
  {
    title: { en: 'The report that circulates today', ar: 'التقرير المتداول اليوم' },
    narration: () => {
      const f = storyFacts()
      const c = city(f.reportTop.airportId)
      return {
        en: `This is the daily aviation report as it circulates today. ${c.en} has the most delayed departures, ${n(f.reportTop.delayed)}, with on-time performance at ${pct(f.reportTop.otp)}. So that is where attention goes. Jeddah looks normal: ${n(f.jedToday.delayed)} delays and ${pct(f.jedToday.otp)} on time.`,
        ar: `هذا تقرير الطيران اليومي كما يُتداول اليوم. لدى ${c.ar} أكثر رحلات المغادرة المتأخرة، ${n(f.reportTop.delayed)} رحلة، والالتزام بالمواعيد ${pct(f.reportTop.otp)}. فيتجه إليه الاهتمام. أما جدة فتبدو طبيعية: ${n(f.jedToday.delayed)} تأخير و${pct(f.jedToday.otp)} في الموعد.`,
      }
    },
    durationMs: 15000,
    spotlight: '[data-testid=report-kpis]',
    cues: [{ atMs: 6000, spotlight: '[data-testid=report-table]', scrollTo: '[data-testid=report-table]' }],
    enter: () => {
      stage({ view: 'report', route: '/overview' })
      later(6000, () => ask({ en: 'Which airport has the most delays today?', ar: 'أي مطار لديه أكثر التأخيرات اليوم؟' }))
    },
  },
  {
    title: { en: 'What the AI sees ahead', ar: 'ما يراه الذكاء الاصطناعي قادماً' },
    narration: () => {
      const f = storyFacts()
      const c = city(f.reportTop.airportId)
      const d = day(f.peakDate)
      return {
        en: `The Command Center reads the same airports forward. ${c.en}'s delays are today's noise. Jeddah breaches its passenger processing capacity in about ${n(f.breachInHours)} hours, peaking at ${pct(f.peakUtil)} of capacity on ${d.en}, as pilgrim arrivals build towards Hajj.`,
        ar: `يقرأ مركز القيادة المطارات نفسها إلى الأمام. تأخيرات ${c.ar} ضجيج اليوم. أما جدة فتتجاوز طاقة معالجة المسافرين بعد نحو ${n(f.breachInHours)} ساعة، وتبلغ الذروة ${pct(f.peakUtil)} من الطاقة في ${d.ar}، مع تزايد وصول الحجاج قبل الحج.`,
      }
    },
    durationMs: 16000,
    spotlight: '[data-testid=headline-insight]',
    cues: [
      { atMs: 6000, spotlight: '[data-testid=kpi-row]' },
      { atMs: 11000, spotlight: '[data-testid=priority-airports]', scrollTo: '[data-testid=priority-airports]' },
    ],
    enter: () => stage({ route: '/overview' }),
  },
  {
    title: { en: 'The Kingdom, live', ar: 'المملكة مباشرة' },
    narration: () => {
      const f = storyFacts()
      return {
        en: `The digital twin shows all airports, the Haramain rail line and the Jeddah to Makkah corridor. ${f.elevatedAirports === 1 ? 'One airport carries' : `${n(f.elevatedAirports)} airports carry`} elevated risk, and it is Jeddah, not the airport in today's report. We play the clock forward and watch the pressure build.`,
        ar: `يعرض التوأم الرقمي جميع المطارات وخط قطار الحرمين وممر جدة إلى مكة. ${f.elevatedAirports === 1 ? 'مطار واحد بمخاطر مرتفعة' : `${n(f.elevatedAirports)} مطارات بمخاطر مرتفعة`}، وهو جدة لا المطار الذي يتصدر تقرير اليوم. نشغّل الساعة إلى الأمام ونراقب تزايد الضغط.`,
      }
    },
    durationMs: 14000,
    playUntilUtc: '2027-05-04T07:00:00Z',
    spotlight: '#main [data-testid=aviation-map]',
    enter: () => {
      stage({ route: '/overview' })
      const s = useApp.getState()
      s.setLayer('risk')
      s.setClockSpeed(7200 / tourScale)
      s.setClockPlaying(true)
      later(6000, () => useApp.getState().selectAirport('JED', { fly: true }))
    },
  },
  {
    title: { en: 'Predictive intelligence', ar: 'الذكاء التنبؤي' },
    narration: () => {
      const f = storyFacts()
      const d = day(f.breachDate)
      return {
        en: `Demand against declared capacity, hour by hour, with its uncertainty band. The first breach lands on ${d.en} around ${f.breachHourLocal}:00. At the peak, about ${n(f.peakGap)} passengers a day exceed what Jeddah can process. The risk score explains which factors drive it.`,
        ar: `الطلب مقابل الطاقة المعلنة ساعة بساعة مع نطاق عدم اليقين. يقع أول تجاوز في ${d.ar} نحو الساعة ${f.breachHourLocal}:00. وفي الذروة يتجاوز نحو ${n(f.peakGap)} مسافر يومياً ما تستطيع جدة معالجته. ويشرح مؤشر المخاطر العوامل المؤثرة.`,
      }
    },
    durationMs: 16000,
    spotlight: '[data-testid=jed-forecast]',
    scrollTo: '[data-testid=jed-forecast]',
    cues: [{ atMs: 8000, spotlight: '[data-testid=risk-table]', scrollTo: '[data-testid=risk-table]' }],
    enter: () => stage({ route: '/predict', airport: 'JED' }),
  },
  {
    title: { en: 'Five entities, one picture', ar: 'خمس جهات، صورة واحدة' },
    narration: {
      en: 'SAR, SAL, the airport, Matarat and the Ministry each see a situation that looks manageable on its own. Only the combined view shows that rail seats, buses, shared ground equipment and planned maintenance squeeze Jeddah in the same hours.',
      ar: 'ترى كل من سار وسال والمطار ومطارات والوزارة وضعاً يبدو قابلاً للإدارة بمفرده. ولا تُظهر إلا الصورة المجمعة أن مقاعد القطار والحافلات ومعدات المناولة المشتركة والصيانة المخططة تضغط على جدة في الساعات نفسها.',
    },
    durationMs: 15000,
    spotlight: '[data-testid=entity-views]',
    cues: [{ atMs: 8000, spotlight: '[data-testid=combined-view]', scrollTo: '[data-testid=combined-view]' }],
    enter: () => stage({ route: '/ecosystem', airport: 'JED' }),
  },
  {
    title: { en: 'Ask Faisal', ar: 'اسأل فيصل' },
    narration: {
      en: 'The President asks one question in their own language. Faisal answers from the current scope, shows how he knows, and keeps the context for follow-ups.',
      ar: 'يطرح الرئيس سؤالاً واحداً بلغته. يجيب فيصل من النطاق الحالي ويبيّن مصدر معرفته ويحتفظ بالسياق لأسئلة المتابعة.',
    },
    durationMs: 14000,
    spotlight: '[data-testid=chat-thread]',
    enter: () => {
      stage({ airport: 'JED' })
      openExpert('faisal')
      later(800, () => ask({ en: 'Why should we prioritise Jeddah over Riyadh?', ar: 'لماذا يجب إعطاء الأولوية لمطار جدة مقارنة بمطار الرياض؟' }))
    },
  },
  {
    title: { en: 'The agent team investigates', ar: 'فريق الوكلاء يحقق' },
    narration: {
      en: 'Airport, mobility, cargo and readiness agents work in parallel, then forecasting, simulation, validation and the briefing. Every result carries its tool inputs and evidence.',
      ar: 'يعمل وكلاء المطار والتنقل والشحن والجاهزية بالتوازي، ثم التنبؤ والمحاكاة والتحقق والإحاطة. كل نتيجة تحمل مدخلات أداتها وأدلتها.',
    },
    durationMs: 20000,
    ready: () => {
      const s = useApp.getState()
      const run = s.activeRunId ? s.runs[s.activeRunId] : undefined
      return !!run && run.state !== 'running'
    },
    enter: () => {
      stage({ route: '/overview', airport: 'JED' })
      startInvestigation(lang() === 'ar' ? 'قيّم جاهزية الحج الوطنية وأعد خطة منسقة' : 'Assess national Hajj readiness and prepare a coordinated plan')
      useApp.getState().setAgentExpanded(true)
    },
  },
  {
    title: { en: 'Simulate the decision', ar: 'محاكاة القرار' },
    narration: () => {
      const sc = storyFacts().scenarios
      return {
        en: `Doing nothing, the arrival queue peaks at ${n(sc.none.maxWaitMin)} minutes. Airport measures alone cut it to ${n(sc.airport.maxWaitMin)}, but push the queue to the kerb: onward waits reach ${n(sc.airport.maxOnwardWaitMin)} minutes. Rail alone leaves the terminal at ${n(sc.rail.maxWaitMin)}, because the terminal is the bottleneck. Coordinated action brings it to ${n(sc.coordinated.maxWaitMin)} minutes, still above the hour.`,
        ar: `دون تدخل يبلغ طابور الوصول ذروته عند ${n(sc.none.maxWaitMin)} دقيقة. وإجراءات المطار وحدها تخفضه إلى ${n(sc.airport.maxWaitMin)}، لكنها تنقل الطابور إلى الرصيف: يصل انتظار النقل اللاحق إلى ${n(sc.airport.maxOnwardWaitMin)} دقيقة. والقطار وحده يترك الصالة عند ${n(sc.rail.maxWaitMin)} لأن الصالة هي عنق الزجاجة. أما العمل المنسق فيخفضه إلى ${n(sc.coordinated.maxWaitMin)} دقيقة، وهو ما زال فوق الساعة.`,
      }
    },
    durationMs: 18000,
    spotlight: '[data-testid=sim-chart]',
    cues: [
      { atMs: 4000, spotlight: '[data-testid=sim-kpis]' },
      { atMs: 9000, spotlight: '[data-testid=sim-kpis]' },
      { atMs: 13000, spotlight: '[data-testid=sim-validation]', scrollTo: '[data-testid=sim-validation]' },
    ],
    enter: () => {
      stage({ route: '/simulator', airport: 'JED', scenario: 'none' })
      later(4000, () => switchScenario('airport'))
      later(8000, () => switchScenario('rail'))
      later(12000, () => switchScenario('coordinated'))
    },
  },
  {
    title: { en: 'AI-optimised plan', ar: 'الخطة المحسّنة بالذكاء الاصطناعي' },
    narration: () => {
      const f = storyFacts()
      const o = f.scenarios.optimized
      return {
        en: `The optimiser searched ${n(f.optimizedEvaluated)} lever combinations within each entity's constraints. Its plan keeps the arrival queue at ${n(o.maxWaitMin)} minutes and onward transport at ${n(o.maxOnwardWaitMin)}, for about SAR ${n(o.costSarM)} million. Every lever names the entity that must approve it.`,
        ar: `بحث المُحسِّن في ${n(f.optimizedEvaluated)} مجموعة من الإجراءات ضمن قيود كل جهة. وتُبقي خطته طابور الوصول عند ${n(o.maxWaitMin)} دقيقة والنقل اللاحق عند ${n(o.maxOnwardWaitMin)}، بتكلفة نحو ${n(o.costSarM)} مليون ريال. وكل إجراء يحدد الجهة التي يجب أن تعتمده.`,
      }
    },
    durationMs: 16000,
    spotlight: '[data-testid=sim-kpis]',
    cues: [{ atMs: 7000, spotlight: '[data-testid=levers]', scrollTo: '[data-testid=levers]' }],
    enter: () => stage({ route: '/simulator', airport: 'JED', scenario: 'optimized' }),
  },
  {
    title: { en: 'Action plan, approved by people', ar: 'خطة عمل يعتمدها البشر' },
    narration: {
      en: 'A bilingual action plan with owners, deadlines and expected benefit. Each action goes to its accountable entity for approval. The platform recommends; people decide.',
      ar: 'خطة عمل ثنائية اللغة بالمسؤولين والمواعيد والأثر المتوقع. يُرسل كل إجراء إلى الجهة المسؤولة لاعتماده. المنصة توصي، والبشر يقررون.',
    },
    durationMs: 15000,
    spotlight: '[data-testid=plan-actions]',
    cues: [
      { atMs: 6000, spotlight: '[data-testid=toast]' },
      { atMs: 9500, spotlight: '[data-testid=actions-table]', scrollTo: '[data-testid=actions-table]' },
    ],
    enter: () => {
      stage({ route: '/briefs', airport: 'JED', scenario: 'optimized' })
      ensurePlan()
      later(5500, () => {
        const plan = useApp.getState().briefs[0]
        const first = plan?.actions[0]
        if (!plan || !first) return
        assignForReview({ action: first.action, owner: first.owner, dueHours: first.byHours, briefId: plan.id, runId: plan.runId })
      })
    },
  },
  {
    title: { en: 'Traditional reporting against AI', ar: 'التقارير التقليدية مقابل الذكاء الاصطناعي' },
    narration: {
      en: 'Side by side: what the report told us this morning, and what the experts found, how early, and what we can now do about it.',
      ar: 'جنباً إلى جنب: ما أخبرنا به التقرير صباح اليوم، وما وجده الخبراء، وكم مبكراً، وما يمكننا فعله الآن.',
    },
    durationMs: 13000,
    spotlight: '[data-testid=traditional-vs-ai]',
    scrollTo: '[data-testid=traditional-vs-ai]',
    enter: () => {
      stage({ route: '/briefs', airport: 'JED', scenario: 'optimized' })
      ensurePlan()
    },
  },
  {
    title: { en: 'How it works, on Cloudera', ar: 'كيف يعمل، على Cloudera' },
    narration: {
      en: 'The same signal, end to end: provider data lands in the existing Cloudera lakehouse with lineage, and the proposed AI layer forecasts, simulates and lets agents call audited tools before the language model writes a word.',
      ar: 'الإشارة نفسها من البداية إلى النهاية: تصل بيانات الجهات إلى منصة Cloudera القائمة مع تتبع الأصل، وتتنبأ طبقة الذكاء الاصطناعي المقترحة وتحاكي، ويستدعي الوكلاء أدوات مدققة قبل أن يكتب النموذج اللغوي أي كلمة.',
    },
    durationMs: 16000,
    spotlight: '[data-testid=arch-diagram]',
    enter: () => {
      stage({ route: '/architecture', airport: 'JED', scenario: 'optimized' })
      later(500, () => useApp.getState().requestArchTrace())
    },
  },
]

// ---------------------------------------------------------------------------------------------
// Vision 2030: published targets against the projection.

export const VISION_STORY: StoryStep[] = [
  {
    title: { en: 'Published targets, projected path', ar: 'المستهدفات المنشورة والمسار المتوقع' },
    narration: () => {
      const f = storyFacts()
      return {
        en: `The published target is ${n(f.target2030M)} million passengers by 2030. On today's synthetic trend the model projects about ${n(f.projected2030M)} million, against about ${n(f.capacity2030M)} million of planned capacity. Published figures and synthetic projections are labelled separately.`,
        ar: `المستهدف المنشور ${n(f.target2030M)} مليون مسافر بحلول 2030. وعلى الاتجاه المصطنع الحالي يتوقع النموذج نحو ${n(f.projected2030M)} مليون، مقابل طاقة مخططة تبلغ نحو ${n(f.capacity2030M)} مليون. وتُميَّز الأرقام المنشورة عن التوقعات المصطنعة.`,
      }
    },
    durationMs: 16000,
    spotlight: '[data-testid=vision-chart]',
    cues: [{ atMs: 8000, spotlight: '[data-testid=vision-gap]', scrollTo: '[data-testid=vision-gap]' }],
    enter: () => stage({ route: '/strategy', tab: 'vision' }),
  },
  {
    title: { en: 'Which projects close the gap', ar: 'أي المشاريع تسد الفجوة' },
    narration: {
      en: 'Accelerating a project moves its capacity forward in the projection. The spill shows where demand would go unserved and which airports hit their limits first.',
      ar: 'تسريع مشروع ينقل طاقته إلى الأمام في التوقع. ويبين الفائض أين سيبقى الطلب دون خدمة وأي المطارات تبلغ حدودها أولاً.',
    },
    durationMs: 14000,
    spotlight: '[data-testid=projects]',
    scrollTo: '[data-testid=projects]',
    cues: [{ atMs: 7000, spotlight: '[data-testid=spill]', scrollTo: '[data-testid=spill]' }],
    enter: () => stage({ route: '/strategy', tab: 'vision' }),
  },
  {
    title: { en: 'Sarah: are we on track?', ar: 'سارة: هل نحن على المسار؟' },
    narration: {
      en: 'Sarah, the Strategy and Vision 2030 Expert, answers with the projection, the capacity gap and the investments that matter most.',
      ar: 'تجيب سارة، خبيرة الاستراتيجية ورؤية 2030، بالتوقع وفجوة الطاقة والاستثمارات الأهم.',
    },
    durationMs: 14000,
    spotlight: '[data-testid=chat-thread]',
    enter: () => {
      stage({})
      openExpert('sarah')
      later(800, () => ask({ en: 'Are we on track to achieve 330 million annual passengers by 2030?', ar: 'هل نحن على المسار الصحيح لتحقيق 330 مليون مسافر سنوياً بحلول 2030؟' }))
    },
  },
]

// ---------------------------------------------------------------------------------------------
// Logistics hub: SAL cargo against the national target.

export const CARGO_STORY: StoryStep[] = [
  {
    title: { en: 'Cargo against the 2030 target', ar: 'الشحن مقابل مستهدف 2030' },
    narration: () => {
      const f = storyFacts()
      return {
        en: `The published air cargo target is ${f.cargoTargetMt.toFixed(1)} million tonnes by 2030. The synthetic projection reaches about ${f.cargo2030Mt.toFixed(1)} million. The hubs table shows where handling capacity runs out first.`,
        ar: `المستهدف المنشور للشحن الجوي ${f.cargoTargetMt.toFixed(1)} مليون طن بحلول 2030. ويبلغ التوقع المصطنع نحو ${f.cargo2030Mt.toFixed(1)} مليون. ويبين جدول المراكز أين تنفد طاقة المناولة أولاً.`,
      }
    },
    durationMs: 15000,
    spotlight: '[data-testid=cargo-gap]',
    cues: [{ atMs: 7000, spotlight: '[data-testid=cargo-hubs]', scrollTo: '[data-testid=cargo-hubs]' }],
    enter: () => stage({ route: '/strategy', tab: 'cargo' }),
  },
  {
    title: { en: 'Khalid: shared resources at Hajj', ar: 'خالد: الموارد المشتركة في الحج' },
    narration: {
      en: 'Khalid, the Cargo and Logistics Expert, explains how SAL cargo shares tugs, dollies and loaders with pilgrim baggage, and why a night cargo shift frees equipment at the peak.',
      ar: 'يشرح خالد، خبير الشحن والخدمات اللوجستية، كيف يتشارك شحن سال القاطرات والعربات والرافعات مع أمتعة الحجاج، ولماذا تحرر نوبة الشحن الليلية المعدات في الذروة.',
    },
    durationMs: 14000,
    spotlight: '[data-testid=chat-thread]',
    enter: () => {
      stage({ airport: 'JED' })
      openExpert('khalid')
      later(800, () => ask({ en: 'How does SAL cargo workload affect airport operational resources?', ar: 'كيف يؤثر حجم عمل شحن سال على موارد المطار التشغيلية؟' }))
    },
  },
  {
    title: { en: 'What if demand rises 25%?', ar: 'ماذا لو زاد الطلب 25%؟' },
    narration: {
      en: 'A demand shock tested against today’s hubs: which run out of capacity, and when.',
      ar: 'صدمة طلب تُختبر مقابل المراكز الحالية: أيها تنفد طاقته ومتى.',
    },
    durationMs: 13000,
    spotlight: '[data-testid=chat-thread]',
    enter: () => {
      stage({})
      openExpert('khalid')
      later(800, () => ask({ en: 'What would happen if cargo demand increased by 25%?', ar: 'ماذا سيحدث لو زاد الطلب على الشحن بنسبة 25%؟' }))
    },
  },
]

// ---------------------------------------------------------------------------------------------
// Passenger experience: the terminal score against the whole journey.

export const EXPERIENCE_STORY: StoryStep[] = [
  {
    title: { en: 'The terminal is not the journey', ar: 'الصالة ليست الرحلة كلها' },
    narration: () => {
      const g = storyFacts().pxGap
      const c = city(g.airportId)
      return {
        en: `${c.en} scores ${n(g.terminal)} inside the terminal, but only ${n(g.journey)} across the whole journey once onward transport is included. That gap is invisible to any single entity.`,
        ar: `تسجل ${c.ar} ${n(g.terminal)} داخل الصالة، لكن ${n(g.journey)} فقط على الرحلة كاملة عند احتساب النقل اللاحق. وهذه الفجوة لا تراها أي جهة بمفردها.`,
      }
    },
    durationMs: 15000,
    spotlight: '[data-testid=px-table]',
    scrollTo: '[data-testid=px-table]',
    enter: () => stage({ route: '/strategy', tab: 'px' }),
  },
  {
    title: { en: 'Omar: rail and the airport', ar: 'عمر: القطار والمطار' },
    narration: {
      en: 'Omar, the Passenger Experience and Mobility Expert, links airport arrivals to Haramain seats and bus departures, and tests a 20% rail increase.',
      ar: 'يربط عمر، خبير تجربة المسافر والتنقل، القادمين إلى المطار بمقاعد قطار الحرمين ورحلات الحافلات، ويختبر زيادة طاقة القطار 20%.',
    },
    durationMs: 15000,
    spotlight: '[data-testid=chat-thread]',
    enter: () => {
      stage({ airport: 'JED' })
      openExpert('omar')
      later(800, () => void askExpert(lang() === 'ar' ? 'ما العلاقة بين القادمين إلى المطار وطاقة قطارات سار؟' : 'What is the relationship between airport arrivals and SAR railway capacity?').then(() =>
        later(4000, () => ask({ en: 'Evaluate the impact of increasing rail capacity by 20%', ar: 'قيّم أثر زيادة طاقة القطار بنسبة 20%' })),
      ))
    },
  },
  {
    title: { en: 'Regulatory intelligence', ar: 'الذكاء التنظيمي' },
    narration: {
      en: 'Compensation paid against eligible delay cases ranks operators for review. These are recommendations to prioritise inspections, not determinations: only authorised GACA staff decide.',
      ar: 'مقارنة التعويضات المدفوعة بحالات التأخير المستحقة ترتب المشغلين للمراجعة. هذه توصيات لترتيب أولويات التفتيش وليست قرارات: لا يقرر إلا موظفو الهيئة المخولون.',
    },
    durationMs: 14000,
    spotlight: '[data-testid=not-determination]',
    cues: [{ atMs: 6000, spotlight: '[data-testid=operators]', scrollTo: '[data-testid=operators]' }],
    enter: () => stage({ route: '/strategy', tab: 'regulatory' }),
  },
]

export const STORIES: Story[] = [
  {
    id: 'hajj',
    title: { en: 'Operation Seamless Hajj', ar: 'عملية حج بلا عوائق' },
    summary: {
      en: 'Full journey: the report against the AI, the 72-hour Jeddah forecast, five entities, the agent team, decision simulation, approvals and architecture',
      ar: 'الرحلة الكاملة: التقرير مقابل الذكاء الاصطناعي، وتوقع جدة لـ 72 ساعة، والجهات الخمس، وفريق الوكلاء، ومحاكاة القرار، والاعتماد، والبنية',
    },
    steps: HAJJ_STORY,
  },
  {
    id: 'vision',
    title: { en: 'Vision 2030 capacity', ar: 'طاقة رؤية 2030' },
    summary: { en: 'Published targets against the projection, the projects that close the gap, and Sarah’s view', ar: 'المستهدفات المنشورة مقابل التوقع، والمشاريع التي تسد الفجوة، ورأي سارة' },
    steps: VISION_STORY,
  },
  {
    id: 'cargo',
    title: { en: 'Logistics hub', ar: 'المركز اللوجستي' },
    summary: { en: 'Cargo against the national target, shared ground resources at Hajj, and a demand shock', ar: 'الشحن مقابل المستهدف الوطني، والموارد الأرضية المشتركة في الحج، وصدمة الطلب' },
    steps: CARGO_STORY,
  },
  {
    id: 'experience',
    title: { en: 'Passenger journey', ar: 'رحلة المسافر' },
    summary: { en: 'The whole journey beyond the terminal, rail and buses, and regulatory recommendations', ar: 'الرحلة كاملة خارج الصالة، والقطار والحافلات، والتوصيات التنظيمية' },
    steps: EXPERIENCE_STORY,
  },
]

export const storyById = (id?: string) => STORIES.find((s) => s.id === id) ?? STORIES[0]
