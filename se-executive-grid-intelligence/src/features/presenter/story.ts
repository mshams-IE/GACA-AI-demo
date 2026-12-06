import { SNAPSHOT } from '../../data/snapshot'
import { officeByName } from '../../data/synthetic/org'
import { opDay, rankedOffices, TODAY, type Place } from '../../data/synthetic/day'
import { evaluatePlan, type PlanEvaluation } from '../../domain/planning'
import { formatTime, toMs } from '../../domain/time'
import type { Bilingual } from '../../domain/types'
import { secondTrip, type SecondTrip } from '../../domain/whatif'
import { askExpert, assignForReview, go, performExpertAction, startInvestigation } from '../../app/controllers'
import { useApp, type View } from '../../app/store'
import { OWNERS } from '../planning/AssignDialog'

/** A moment inside a step: what to spotlight and where to scroll, `atMs` after the step starts. */
export interface Cue {
  atMs: number
  spotlight?: string | string[]
  scrollTo?: string
}

export interface StoryStep {
  title: Bilingual
  /** A function when the narration quotes figures: they are read from the snapshot, never typed in. */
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
  id: 'riyadh' | 'khobar' | 'jeddah' | 'abha'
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

const t = (hhmm: string) => `2026-08-12T${hhmm}:00Z`
const lang = () => useApp.getState().locale
const ask = (q: Bilingual) => void askExpert(q[lang()])
const n = (v: number) => Math.round(v).toLocaleString('en-US')

// ---------------------------------------------------------------------------------------------
// Staging. Each step sets the whole state it needs, so it can be entered from any other step,
// backwards included, and leaves nothing of the previous step behind.

interface Stage {
  view?: View
  route?: string
  /** UTC time, or 'default' for the snapshot's 14:30 AST moment. */
  clock?: string
  region?: string
  substation?: string
  budget?: number
  growth?: number
}

const RYD_SS = 'SS-RYD-247'
const RYD_INC = 'INC-RYD-0812-01'

export function stage(o: Stage) {
  const s = useApp.getState()
  s.setClockPlaying(false)
  s.setAgentExpanded(false)
  s.openReport(undefined)
  s.setWhatIf({ secondTrip: false, ambientDeltaC: 0 })
  s.setPlanning({ budgetSarM: o.budget ?? 5, demandGrowthPct: o.growth ?? 0, windowHours: 12 })
  const view = o.view ?? 'experts'
  if (s.view !== view) s.setView(view, { keepPresenter: true })
  if (o.clock) s.setClock(toMs(o.clock === 'default' ? SNAPSHOT.defaultClockUtc : o.clock))
  if (o.substation) {
    if (useApp.getState().substationId !== o.substation) useApp.getState().selectSubstation(o.substation, { fly: false })
  } else if (o.region) useApp.getState().selectRegion(o.region)
  if (o.route) go(o.route)
}

function openExpert(id: string) {
  useApp.getState().setExpertId(id)
  go(`/experts/${id}/chat`)
}

/** The brief step needs a brief; when it is entered without the investigation, run one quickly. */
function ensureBrief() {
  const s = useApp.getState()
  if (s.briefs.length) return
  const pace = s.paceMs
  s.setPace(60)
  startInvestigation()
  useApp.getState().setPace(pace)
}

// ---------------------------------------------------------------------------------------------
// Figures quoted in the narration, from the same functions the screens use.

export interface StoryFacts {
  countLeader: Place
  minutesLeader: Place
  khobar: Place
  stress: (typeof SNAPSHOT.stressEvents)[number]
  tripTime: string
  feedersOff: number
  interrupted: number
  plan5: PlanEvaluation
  plan7: PlanEvaluation
  second: SecondTrip
}

let factsMemo: StoryFacts | undefined
export function storyFacts(): StoryFacts {
  if (factsMemo) return factsMemo
  const clockMs = toMs(SNAPSHOT.defaultClockUtc)
  const D = opDay(clockMs)
  const byCount = rankedOffices(D, TODAY)
  const byMinutes = rankedOffices(D, TODAY, 'minutes')
  const inc = SNAPSHOT.incidents.find((i) => i.id === RYD_INC)!
  const plan = (budgetSarM: number) => evaluatePlan({ incidentId: RYD_INC, budgetSarM, windowHours: 12, demandGrowthPct: 0, clockMs })
  const plan5 = plan(5)
  factsMemo = {
    countLeader: byCount[0],
    minutesLeader: byMinutes[0],
    khobar: byCount.find((p) => p.key === officeByName('Al Khobar')?.office) ?? byCount[0],
    stress: SNAPSHOT.stressEvents.find((e) => e.regionId === 'riyadh')!,
    tripTime: formatTime(inc.eventAtUtc, 'en', false),
    feedersOff: plan5.interruptedFeeders.length,
    interrupted: plan5.totalInterrupted,
    plan5,
    plan7: plan(7),
    second: secondTrip({ incidentId: RYD_INC, clockMs, demandGrowthPct: 0, ambientDeltaC: 0 })!,
  }
  return factsMemo
}

// ---------------------------------------------------------------------------------------------
// Riyadh: the full journey, opening with what the daily report shows against what the experts show.

export const STORY: StoryStep[] = [
  {
    title: { en: 'The report that circulates today', ar: 'التقرير المتداول اليوم' },
    narration: () => {
      const f = storyFacts()
      return {
        en: `This is the daily outage report as it circulates today. By count, ${f.countLeader.name.en} leads with ${n(f.countLeader.tally.outages)} outages today, so that is where attention goes.`,
        ar: `هذا تقرير الانقطاعات اليومي كما يُتداول اليوم. حسب العدد يتصدر ${f.countLeader.name.ar} بـ ${n(f.countLeader.tally.outages)} انقطاعاً اليوم، فيتجه إليه الاهتمام.`,
      }
    },
    durationMs: 14000,
    spotlight: '[data-testid=report-kpis]',
    cues: [{ atMs: 5000, spotlight: '[data-testid=overview-row]', scrollTo: '[data-testid=overview-row]' }],
    enter: () => {
      stage({ view: 'report', route: '/overview', clock: 'default' })
      useApp.getState().setReportDay('today')
      later(5000, () => ask({ en: 'Which office has the most outages today?', ar: 'أي مكتب لديه أكثر الانقطاعات اليوم؟' }))
    },
  },
  {
    title: { en: 'What the digital experts see', ar: 'ما يراه الخبراء الرقميون' },
    narration: () => {
      const f = storyFacts()
      const m = f.minutesLeader
      return {
        en: `The digital experts read the same records with customers and duration. ${m.name.en} had only ${n(m.tally.outages)} outages, but ${n(m.tally.customersOff)} customers are still off and a hospital is on backup: it leads on customer-minutes. ${f.countLeader.name.en} is a recurring problem, not today's emergency.`,
        ar: `يقرأ الخبراء الرقميون السجلات نفسها مع العملاء والمدة. لدى ${m.name.ar} ${n(m.tally.outages)} انقطاعات فقط، لكن ${n(m.tally.customersOff)} عميل ما زالوا دون كهرباء ومستشفى يعمل على الاحتياطي: إنه الأعلى في دقائق انقطاع العملاء. أما ${f.countLeader.name.ar} فمشكلة متكررة، وليست طارئ اليوم.`,
      }
    },
    durationMs: 15000,
    spotlight: '[data-testid=office-watch]',
    scrollTo: '[data-testid=office-watch]',
    enter: () => stage({ view: 'experts', route: '/overview', clock: 'default' }),
  },
  {
    title: { en: 'A transformer trips', ar: 'فصل محول' },
    narration: () => {
      const f = storyFacts()
      return {
        en: `Here is how Riyadh's day unfolded. At ${f.tripTime}, with demand ${n(f.stress.demandIncreaseMw)} MW above forecast and ${n(f.stress.capacityReductionMw)} MW less capacity, the overtemperature protection on North Riyadh 247 transformer A operates. ${n(f.feedersOff)} feeders lose supply, including a hospital feeder.`,
        ar: `هكذا جرى يوم الرياض. الساعة ${f.tripTime}، والطلب أعلى من التوقع بـ ${n(f.stress.demandIncreaseMw)} ميجاواط والسعة أقل بـ ${n(f.stress.capacityReductionMw)} ميجاواط، تعمل حماية الحرارة على المحول A في شمال الرياض 247. تنقطع التغذية عن ${n(f.feedersOff)} مغذيات من بينها مغذي مستشفى.`,
      }
    },
    durationMs: 13000,
    playUntilUtc: t('10:12'),
    spotlight: '#main [data-testid=grid-map]',
    enter: () => {
      stage({ route: '/overview', clock: t('09:58') })
      const s = useApp.getState()
      s.setLayer('outage')
      s.backToKingdom()
      s.setClockSpeed(60 / tourScale)
      s.setClockPlaying(true)
    },
  },
  {
    title: { en: 'Drill into Riyadh', ar: 'التعمق في الرياض' },
    narration: {
      en: 'By 14:30 the remaining transformer is above its alarm temperature. We move from the Kingdom to Riyadh and to the substation.',
      ar: 'بحلول الساعة 14:30 تجاوز المحول المتبقي حرارة الإنذار. ننتقل من المملكة إلى الرياض ثم إلى المحطة.',
    },
    durationMs: 10000,
    playUntilUtc: SNAPSHOT.defaultClockUtc,
    spotlight: '#main [data-testid=grid-map]',
    enter: () => {
      stage({ route: '/overview', clock: t('10:12'), region: 'riyadh' })
      const s = useApp.getState()
      s.setClockSpeed(900 / tourScale)
      s.setClockPlaying(true)
      later(2200, () => useApp.getState().selectSubstation(RYD_SS))
    },
  },
  {
    title: { en: 'Substation investigation', ar: 'التحقيق في المحطة' },
    narration: {
      en: 'Loading against limits, temperature trends, the one-line diagram and the timeline. The cause is a suspected driver until inspection confirms it.',
      ar: 'التحميل مقابل الحدود واتجاهات الحرارة والمخطط الأحادي والجدول الزمني. السبب مشتبه به حتى يؤكده الفحص.',
    },
    durationMs: 18000,
    spotlight: '[data-testid=load-bars]',
    scrollTo: '[data-testid=load-bars]',
    cues: [
      { atMs: 4500, spotlight: '[data-testid=telemetry]', scrollTo: '[data-testid=telemetry]' },
      { atMs: 9000, spotlight: '[data-testid=one-line]', scrollTo: '[data-testid=one-line]' },
      { atMs: 13500, spotlight: '[data-testid=incident-timeline]', scrollTo: '[data-testid=incident-timeline]' },
    ],
    enter: () => stage({ route: '/outages', clock: 'default', substation: RYD_SS }),
  },
  {
    title: { en: 'Ask the expert', ar: 'اسأل الخبير' },
    narration: {
      en: 'The executive asks one question in their own language. The expert answers from the current scope and keeps the context for follow-ups.',
      ar: 'يطرح المسؤول سؤالاً واحداً بلغته. يجيب الخبير من النطاق الحالي ويحتفظ بالسياق لأسئلة المتابعة.',
    },
    durationMs: 12000,
    spotlight: '[data-testid=chat-thread]',
    enter: () => {
      stage({ clock: 'default', substation: RYD_SS })
      openExpert('grid')
      later(800, () => ask({ en: 'What should I be concerned about right now?', ar: 'بماذا يجب أن أقلق الآن؟' }))
    },
  },
  {
    title: { en: 'The operations team investigates', ar: 'فريق العمليات يحقق' },
    narration: {
      en: 'Topology, diagnostics and customer specialists work in parallel, then planning, validation and briefing. Every result carries its tool inputs and evidence.',
      ar: 'يعمل متخصصو الطوبولوجيا والتشخيص وأثر العملاء بالتوازي، ثم التخطيط والتحقق والإحاطة. كل نتيجة تحمل مدخلات أداتها وأدلتها.',
    },
    durationMs: 20000,
    ready: () => {
      const s = useApp.getState()
      const run = s.activeRunId ? s.runs[s.activeRunId] : undefined
      return !!run && run.state !== 'running'
    },
    enter: () => {
      stage({ route: '/outages', clock: 'default', substation: RYD_SS })
      startInvestigation(lang() === 'ar' ? 'تحقيق في حادث شمال الرياض 247' : 'Investigate the North Riyadh 247 incident')
      useApp.getState().setAgentExpanded(true)
    },
  },
  {
    title: { en: 'Compare options: SAR 5M, then 7M', ar: 'مقارنة الخيارات: 5 ثم 7 ملايين ريال' },
    narration: () => {
      const f = storyFacts()
      return {
        en: `SAR 5 million restores all ${n(f.plan5.plan.restoredInWindow)} interrupted connections within 12 hours, for SAR ${f.plan5.plan.costSarM}M. SAR 7 million restores no more, but removes the second-trip exposure for ${n(f.plan5.plan.exposureConnections - f.plan7.plan.exposureConnections)} connections on the remaining transformer.`,
        ar: `5 ملايين ريال تستعيد جميع التوصيلات المنقطعة وعددها ${n(f.plan5.plan.restoredInWindow)} خلال 12 ساعة بتكلفة ${f.plan5.plan.costSarM} مليون ريال. 7 ملايين لا تستعيد أكثر، لكنها تزيل خطر الفصل الثاني عن ${n(f.plan5.plan.exposureConnections - f.plan7.plan.exposureConnections)} توصيلة على المحول المتبقي.`,
      }
    },
    durationMs: 16000,
    spotlight: '[data-testid=plan-summary]',
    enter: () => {
      stage({ route: '/planning', clock: 'default', substation: RYD_SS, budget: 5 })
      later(7000, () => {
        useApp.getState().setPlanning({ budgetSarM: 7 })
        ask({ en: 'What changes with SAR 7 million?', ar: 'ما الذي يتغير مع 7 مليون ريال؟' })
      })
    },
  },
  {
    title: { en: 'What if the second transformer trips?', ar: 'ماذا لو فصل المحول الثاني؟' },
    narration: () => {
      const f = storyFacts()
      const facility = f.second.addedCriticalFacilities[0]?.name
      return {
        en: `The last in-service transformer carries ${n(f.second.addedConnections)} more connections${facility ? `, including ${facility.en}` : ''}. Raise the heat and demand and watch it approach its trip setting.`,
        ar: `المحول العامل الأخير يغذي ${n(f.second.addedConnections)} توصيلة إضافية${facility ? ` بما فيها ${facility.ar}` : ''}. ارفع الحرارة والطلب وشاهد اقترابه من إعداد الفصل.`,
      }
    },
    durationMs: 13000,
    spotlight: '[data-testid=whatif-card]',
    scrollTo: '[data-testid=whatif-card]',
    enter: () => {
      stage({ route: '/planning', clock: 'default', substation: RYD_SS, budget: 7 })
      performExpertAction({ kind: 'simulate_second_trip', label: { en: '', ar: '' } })
      later(3500, () => useApp.getState().setWhatIf({ ambientDeltaC: 4 }))
      later(6500, () => useApp.getState().setPlanning({ demandGrowthPct: 8 }))
    },
  },
  {
    title: { en: 'Executive brief and action', ar: 'الملخص التنفيذي والإجراء' },
    narration: {
      en: 'A bilingual brief, ready to print or share, and an action assigned for operational review. Nothing is switched or dispatched from this screen.',
      ar: 'ملخص ثنائي اللغة جاهز للطباعة أو المشاركة، وإجراء محال للمراجعة التشغيلية. لا يتم أي تحويل أو إرسال من هذه الشاشة.',
    },
    durationMs: 14000,
    spotlight: '[data-testid=brief-card]',
    cues: [
      { atMs: 6000, spotlight: '[data-testid=toast]' },
      { atMs: 9500, spotlight: '[data-testid=actions-table]', scrollTo: '[data-testid=actions-table]' },
    ],
    enter: () => {
      stage({ route: '/briefs', clock: 'default', substation: RYD_SS, budget: 7 })
      ensureBrief()
      later(5500, () => {
        const s = useApp.getState()
        const brief = s.briefs[0]
        if (!brief) return
        assignForReview({
          action: { en: `Review executive brief ${brief.id} recommendation`, ar: `مراجعة توصية الملخص التنفيذي ${brief.id}` },
          owner: OWNERS[1][s.locale],
          dueHours: 4,
          briefId: brief.id,
          incidentId: brief.scope.incidentId,
        })
      })
    },
  },
  {
    title: { en: 'How it works, on Cloudera', ar: 'كيف يعمل، على Cloudera' },
    narration: {
      en: 'The same trip, end to end: the breaker event is ingested, detected in seconds, stored once with lineage, and investigated by agents that call audited tools before the language model writes a word.',
      ar: 'الفصل نفسه من البداية إلى النهاية: يُستوعب حدث القاطع، ويُكتشف خلال ثوانٍ، ويُحفظ مرة واحدة مع تتبع الأصل، ويحقق فيه وكلاء يستدعون أدوات مدققة قبل أن يكتب النموذج اللغوي أي كلمة.',
    },
    durationMs: 16000,
    spotlight: '[data-testid=arch-diagram]',
    enter: () => {
      stage({ route: '/architecture', clock: 'default', substation: RYD_SS, budget: 7 })
      later(500, () => useApp.getState().requestArchTrace('incident'))
    },
  },
]

// ---------------------------------------------------------------------------------------------
// Al Khobar: the recurring problem the report points at, read by three experts.

const KHOBAR = officeByName('Al Khobar')

export const KHOBAR_STORY: StoryStep[] = [
  {
    title: { en: 'Al Khobar leads the report', ar: 'الخبر يتصدر التقرير' },
    narration: () => {
      const k = storyFacts().khobar
      return {
        en: `By count, Al Khobar leads today's report with ${n(k.tally.outages)} outages, most of them salt flashovers on coastal feeders in the early morning. The report counts them; it cannot say why they keep happening.`,
        ar: `حسب العدد يتصدر الخبر تقرير اليوم بـ ${n(k.tally.outages)} انقطاعاً، معظمها وميض بسبب الأملاح على المغذيات الساحلية في الصباح الباكر. التقرير يعدّها، لكنه لا يقول لماذا تتكرر.`,
      }
    },
    durationMs: 14000,
    spotlight: '[data-testid=report-kpis]',
    cues: [{ atMs: 5000, spotlight: '[data-testid=overview-row]', scrollTo: '[data-testid=overview-row]' }],
    enter: () => {
      stage({ view: 'report', route: '/overview', clock: 'default' })
      const s = useApp.getState()
      s.setReportDay('today')
      if (KHOBAR) s.setReportFocus({ region: KHOBAR.region, department: KHOBAR.department, officeId: KHOBAR.id })
      later(5000, () => ask({ en: 'Tell me about Al Khobar', ar: 'أخبرني عن الخبر' }))
    },
  },
  {
    title: { en: 'Noura: why it keeps tripping', ar: 'نورة: لماذا يتكرر الفصل' },
    narration: {
      en: 'Noura, the Asset Health Expert, reads the recorded causes, the repeat feeders and each substation’s insulator pollution and washing.',
      ar: 'تقرأ نورة، خبيرة صحة الأصول، الأسباب المسجلة والمغذيات المتكررة وتلوث العوازل وغسيلها في كل محطة.',
    },
    durationMs: 14000,
    spotlight: '[data-testid=chat-thread]',
    enter: () => {
      stage({ clock: 'default' })
      openExpert('asset')
      later(800, () => ask({ en: 'Why does Al Khobar keep tripping?', ar: 'لماذا يتكرر الفصل في الخبر؟' }))
    },
  },
  {
    title: { en: 'Sarah: what a fix would cost', ar: 'سارة: تكلفة المعالجة' },
    narration: {
      en: 'Sarah, the Restoration Planning Expert, prices insulator washing, silicone coating and polymer replacement against the salt outages they would have prevented over the last 12 months.',
      ar: 'تسعّر سارة، خبيرة تخطيط الاستعادة، غسيل العوازل والطلاء السيليكوني والاستبدال بعوازل بوليمرية مقابل انقطاعات الأملاح التي كانت ستمنعها خلال الاثني عشر شهراً الماضية.',
    },
    durationMs: 14000,
    spotlight: '[data-testid=chat-thread]',
    enter: () => {
      stage({ clock: 'default' })
      openExpert('planning')
      later(800, () => ask({ en: 'What would it cost to fix Al Khobar?', ar: 'كم تكلفة معالجة الخبر؟' }))
    },
  },
  {
    title: { en: 'Faisal: recurring problem or emergency?', ar: 'فيصل: مشكلة متكررة أم طارئ؟' },
    narration: {
      en: 'Faisal puts the two side by side. Al Khobar had more outages; Riyadh North cost customers more. One needs a programme, the other needs restoring now.',
      ar: 'يضع فيصل الاثنين جنباً إلى جنب. الخبر سجل انقطاعات أكثر، وشمال الرياض كلّف العملاء أكثر. الأول يحتاج برنامجاً، والثاني يحتاج استعادة الآن.',
    },
    durationMs: 14000,
    spotlight: '[data-testid=chat-thread]',
    enter: () => {
      stage({ clock: 'default' })
      openExpert('grid')
      later(800, () => ask({ en: 'Compare Al Khobar and Riyadh North', ar: 'قارن الخبر وشمال الرياض' }))
    },
  },
]

// ---------------------------------------------------------------------------------------------
// Short regional stories.

function regionalStory(id: 'jeddah' | 'abha', regionId: string, substationId: string, title: Bilingual, summary: Bilingual, situation: Bilingual, questions: [Bilingual, Bilingual]): Story {
  return {
    id,
    title,
    summary,
    steps: [
      {
        title: { en: 'National situation', ar: 'الوضع الوطني' },
        narration: situation,
        durationMs: 9000,
        spotlight: '#main [data-testid=grid-map]',
        enter: () => {
          stage({ route: '/overview', clock: 'default' })
          useApp.getState().backToKingdom()
        },
      },
      {
        title: { en: `Drill into ${title.en}`, ar: `التعمق في ${title.ar}` },
        narration: { en: 'From the Kingdom to the region, then to the affected substation.', ar: 'من المملكة إلى المنطقة ثم إلى المحطة المتأثرة.' },
        durationMs: 8000,
        spotlight: '#main [data-testid=grid-map]',
        enter: () => {
          stage({ route: '/overview', clock: 'default', region: regionId })
          later(1900, () => useApp.getState().selectSubstation(substationId))
        },
      },
      {
        title: { en: 'Substation investigation', ar: 'التحقيق في المحطة' },
        narration: { en: 'Feeders, timeline and the restoration estimate for this incident.', ar: 'المغذيات والجدول الزمني وتقدير الاستعادة لهذا الحادث.' },
        durationMs: 10000,
        spotlight: '[data-testid=feeder-table]',
        scrollTo: '[data-testid=feeder-table]',
        cues: [{ atMs: 5000, spotlight: '[data-testid=incident-timeline]', scrollTo: '[data-testid=incident-timeline]' }],
        enter: () => stage({ route: '/outages', clock: 'default', substation: substationId }),
      },
      {
        title: { en: 'Ask the expert', ar: 'اسأل الخبير' },
        narration: { en: 'Two questions an executive would ask, answered from the current scope.', ar: 'سؤالان قد يطرحهما المسؤول، والإجابة من النطاق الحالي.' },
        durationMs: 13000,
        spotlight: '[data-testid=chat-thread]',
        enter: () => {
          stage({ clock: 'default', substation: substationId })
          openExpert('grid')
          later(800, () => void askExpert(questions[0][lang()]).then(() => later(4000, () => ask(questions[1]))))
        },
      },
    ],
  }
}

export const STORIES: Story[] = [
  {
    id: 'riyadh',
    title: { en: 'Riyadh transformer trip', ar: 'فصل محول الرياض' },
    summary: { en: 'Full journey: the report against the experts, the trip, investigation, options, what-if, brief and architecture', ar: 'الرحلة الكاملة: التقرير مقابل الخبراء، ثم الفصل والتحقيق والخيارات وماذا لو والملخص والبنية' },
    steps: STORY,
  },
  {
    id: 'khobar',
    title: { en: 'Al Khobar salt flashovers', ar: 'وميض الأملاح في الخبر' },
    summary: { en: 'A recurring problem: causes, costed fixes and how it compares with Riyadh North', ar: 'مشكلة متكررة: الأسباب وتكلفة المعالجة ومقارنتها بشمال الرياض' },
    steps: KHOBAR_STORY,
  },
  regionalStory(
    'jeddah',
    'makkah',
    'SS-JED-133',
    { en: 'Jeddah cable fault', ar: 'عطل كابل جدة' },
    { en: 'Underground cable fault in restoration', ar: 'عطل كابل أرضي قيد الاستعادة' },
    { en: 'Jeddah North 133 lost a feeder to an underground cable fault this morning; crews are restoring it.', ar: 'فقدت محطة شمال جدة 133 مغذياً بسبب عطل كابل أرضي صباح اليوم، والفرق تعمل على الاستعادة.' },
    [
      { en: 'Which customers are affected?', ar: 'من هم العملاء المتأثرون؟' },
      { en: 'When will customers be restored?', ar: 'متى تعود الخدمة للعملاء؟' },
    ],
  ),
  regionalStory(
    'abha',
    'asir',
    'SS-ABH-027',
    { en: 'Abha dust storm', ar: 'عاصفة أبها الترابية' },
    { en: 'Overhead line faults after a dust storm', ar: 'أعطال خطوط هوائية بعد عاصفة ترابية' },
    { en: 'A dust storm over Asir tripped two overhead feeders at Abha 027 shortly before 14:00.', ar: 'تسببت عاصفة ترابية فوق عسير في فصل مغذيين هوائيين في أبها 027 قبيل الساعة 14:00.' },
    [
      { en: 'Why did the feeders trip?', ar: 'لماذا فصلت المغذيات؟' },
      { en: 'When will customers be restored?', ar: 'متى تعود الخدمة للعملاء؟' },
    ],
  ),
]

export const storyById = (id?: string) => STORIES.find((s) => s.id === id) ?? STORIES[0]
