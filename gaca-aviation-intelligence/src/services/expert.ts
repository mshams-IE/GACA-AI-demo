import { CARGO_HUBS, cargoScenario } from '../data/aviation/cargo'
import { DATASETS } from '../data/aviation/catalog'
import { COMPLAINT_CATEGORIES, EXPERIENCE, journeyIndex, STAGE_LABEL, STAGES, terminalScore } from '../data/aviation/experience'
import { AIRPORTS, airportById, DATA_VERSION, DESTINATIONS, MAINTENANCE, orgById, PROJECTS, PUBLISHED, SIM_TODAY } from '../data/aviation/master'
import { opsDay, opsOn, addDays } from '../data/aviation/operations'
import { rankedOperators } from '../data/aviation/regulatory'
import { airportOutlook, backtest, cargoProjection, nationalCapacity, nationalProjection } from '../domain/models/forecast'
import { HAJJ_DATES, LEVERS, NO_LEVERS, NOW_HOUR, ONWARD_STANDARD_MIN, optimize, runScenario, SCENARIO_LABEL, simulate, uncertainty, WAIT_STANDARD_MIN, type HajjLevers, type LeverKey, type ScenarioId } from '../domain/models/hajjModel'
import { conventionalRanking, FACTORS, riskOf, riskRanking } from '../domain/models/risk'
import type { AgentRun, AgentStepId, Bilingual, KeyValue, Locale } from '../domain/types'
import { expertById, type ExpertId } from '../features/experts/catalog'
import { classify, fold, parseAirports, parsePercent, parseProject, splitParts } from './nlu'
import { fmtDay, lookupKnowledge, n0, pct } from './tools'

/**
 * The local Digital Expert: every answer is composed from the synthetic lakehouse through the same models the
 * screens use, so a figure in a reply always matches the chart or table it refers to.
 */

export type Intent =
  | 'briefing_today'
  | 'attention'
  | 'why_jeddah'
  | 'hajj_risks'
  | 'rail_relation'
  | 'no_intervention'
  | 'readiness'
  | 'cargo_impact'
  | 'rail_scenario'
  | 'compare_interventions'
  | 'best_combo'
  | 'action_plan'
  | 'board_report'
  | 'vision_track'
  | 'capacity_limits'
  | 'invest_priority'
  | 'accelerate_project'
  | 'connectivity'
  | 'cargo_growth'
  | 'cargo_scenario'
  | 'passenger_experience'
  | 'resilience'
  | 'regulatory'
  | 'airport_status'
  | 'delays_today'
  | 'what_if'
  | 'data_source'
  | 'forecast'
  | 'explain_model'
  | 'architecture'
  | 'knowledge'
  | 'why'
  | 'multi'
  | 'clarify'
  | 'limit'
  | 'unknown'

export interface ExpertContext {
  clockMs: number
  airportId?: string
  scenarioId: ScenarioId
  levers: HajjLevers
}

export interface ExpertTurnMemory {
  intent: Intent
  airportId?: string
  pct?: number
  noticed?: string[]
}

export interface AnswerChart {
  kind: 'line' | 'bar'
  title: Bilingual
  x: Bilingual[]
  series: { key: string; label: Bilingual; values: (number | null)[]; unit: string; kind?: 'line' | 'bar'; axis?: 'left' | 'right' }[]
  refs?: { value: number; label: Bilingual }[]
  horizontal?: boolean
}

export type ExpertAction =
  | { kind: 'run_investigation'; label: Bilingual }
  | { kind: 'open_airport'; airportId: string; label: Bilingual }
  | { kind: 'open_simulator'; scenarioId?: ScenarioId; levers?: Partial<HajjLevers>; label: Bilingual }
  | { kind: 'open_page'; path: '/predict' | '/ecosystem' | '/strategy' | '/briefs' | '/overview'; label: Bilingual }
  | { kind: 'open_architecture'; trace?: boolean; label: Bilingual }
  | { kind: 'handoff'; expertId: string; question: string; label: Bilingual }
  | { kind: 'ask'; question: Bilingual; label: Bilingual }

export interface ExpertAnswer {
  intent: Intent
  conclusion: Bilingual
  points: Bilingual[]
  metrics: KeyValue[]
  actions: ExpertAction[]
  basis: Bilingual
  memory: ExpertTurnMemory
  scopePatch?: Partial<ExpertContext>
  source?: 'local' | 'model'
  model?: string
  toolCalls?: { name: string; ms: number }[]
  grounding?: { verified: boolean; unverified: string[]; checked: number }
  parts?: ExpertAnswer[]
  lead?: Bilingual
  insight?: Bilingual
  followUps?: Bilingual[]
  chart?: AnswerChart
  /** Answered from Today's report only. */
  layer?: 'report'
  /** Knowledge-base passages quoted. */
  citations?: { ref: string; title: Bilingual; kind: 'synthetic' | 'official'; url?: string }[]
  howIKnow?: { specialists: AgentStepId[]; tools: string[]; evidence: string[]; notes: Bilingual[] }
}

export interface ExpertHooks {
  onToken?: (text: string) => void
  onReset?: () => void
  onTool?: (name: string, step: AgentStepId | undefined, state: 'running' | 'done') => void
}

export interface ExpertRequest {
  question: string
  locale: Locale
  context: ExpertContext
  previous?: ExpertTurnMemory
  latestRun?: AgentRun
  expertId?: string
  turn?: number
}

export interface ExpertProvider {
  readonly id: string
  answer(req: ExpertRequest, hooks?: ExpertHooks): Promise<ExpertAnswer>
}

const L = (en: string, ar: string): Bilingual => ({ en, ar })
const ask = (en: string, ar: string): ExpertAction => ({ kind: 'ask', question: L(en, ar), label: L(en, ar) })
const q = (en: string, ar: string) => L(en, ar)
const m = (v: number) => (v / 1e6).toFixed(1)
const ds = (...ids: string[]) => ids.filter((id) => DATASETS.some((d) => d.id === id) || id.startsWith('KB-') || id.startsWith('PUB-'))
const hoursFromClock = (ctx: ExpertContext) => Math.max(0, Math.floor((ctx.clockMs - Date.parse('2027-05-02T07:00:00Z')) / 3600_000))

export { classify }

/* ------------------------------------------------------------------ */
/* Composition helpers                                                 */
/* ------------------------------------------------------------------ */

function answer(intent: Intent, conclusion: Bilingual, points: Bilingual[], o: Partial<ExpertAnswer> & { specialists?: AgentStepId[]; tools?: string[]; evidence?: string[]; notes?: Bilingual[] } = {}): ExpertAnswer {
  const { specialists = [], tools = [], evidence = [], notes = [], ...rest } = o
  return {
    intent,
    conclusion,
    points,
    metrics: [],
    actions: [],
    basis: L(`Synthetic lakehouse ${DATA_VERSION}`, `مستودع البيانات المصطنع ${DATA_VERSION}`),
    memory: { intent },
    source: 'local',
    howIKnow: { specialists, tools, evidence: [...new Set(evidence)], notes: [L('All operational data in this demonstration is synthetic.', 'جميع البيانات التشغيلية في هذا العرض مصطنعة.'), ...notes] },
    ...rest,
  }
}

const LEADS: Record<ExpertId, Bilingual[]> = {
  faisal: [L('', ''), L('Looking across all five data providers,', 'بالنظر إلى بيانات الجهات الخمس،')],
  noura: [L('From the readiness data,', 'من بيانات الجاهزية،'), L('', '')],
  omar: [L('From the passenger’s side,', 'من جهة المسافر،'), L('', '')],
  sarah: [L('Strategically,', 'من منظور استراتيجي،'), L('', '')],
  khalid: [L('On the cargo side,', 'من جهة الشحن،'), L('', '')],
  reem: [L('The models say:', 'تقول النماذج:'), L('', '')],
}

export function withLead(a: Pick<ExpertAnswer, 'lead' | 'conclusion'>): Bilingual {
  if (!a.lead || !a.lead.en) return a.conclusion
  const first = a.conclusion.en.split(/[\s,:]/)[0]
  const common = /^(The|A|An|It|Its|Without|Because|Not|No|Yes|Adding|Bringing|Two|Three|Four|Five|Six|Seven|Prioritise|Moving|This|These|They|Board|Demand|Across|Year|All|Every|Each|Most|Only|Rail|Buses|Air|Passenger|Passengers|Capacity|Forecast|Waits|If|When|Over|Today|Today's|Doing|Of|Coordinated|Cargo|Matarat's|On)$/.test(first)
  const en = a.lead.en.endsWith(',') && common ? a.conclusion.en[0].toLowerCase() + a.conclusion.en.slice(1) : a.conclusion.en
  return L(`${a.lead.en} ${en}`, `${a.lead.ar} ${a.conclusion.ar}`)
}

const ap = (id: string) => airportById(id)!
const city = (id: string) => ap(id).city

/* ------------------------------------------------------------------ */
/* Families                                                            */
/* ------------------------------------------------------------------ */

function briefingToday(ctx: ExpertContext): ExpertAnswer {
  const date = SIM_TODAY
  const ops = opsOn(date)
  const flights = ops.reduce((s, o) => s + o.scheduledFlights, 0)
  const pax = ops.reduce((s, o) => s + o.pax, 0)
  const delayed = ops.reduce((s, o) => s + o.delayedDepartures, 0)
  const deps = ops.reduce((s, o) => s + Math.round(o.scheduledFlights / 2), 0)
  const otp = 1 - delayed / deps
  const conv = conventionalRanking()[0]
  const top = riskRanking()[0]
  const base = simulate()
  const breach = (base.firstBreachInHours ?? 0) - hoursFromClock(ctx)
  const nat = nationalProjection()
  return answer(
    'briefing_today',
    L(
      `The network is running normally today: ${n0(flights)} flights and about ${n0(pax)} passengers, ${pct(otp)} of departures on time. The one thing that needs your attention is not in today's numbers: Jeddah is heading for a capacity breach in about ${breach} hours as the Hajj arrival peak builds.`,
      `تعمل الشبكة اليوم بشكل طبيعي: ${n0(flights)} رحلة ونحو ${n0(pax)} مسافر، و${pct(otp)} من الرحلات المغادرة في موعدها. الأمر الوحيد الذي يستحق انتباهك ليس في أرقام اليوم: مطار جدة يتجه إلى تجاوز طاقته خلال نحو ${breach} ساعة مع تصاعد ذروة وصول الحجاج.`,
    ),
    [
      L(`${city(conv.airportId).en} has the most delays today (${conv.todayDelayed} delayed departures, ${pct(conv.todayOtp)} on time) after a dust event; it is recovering and its 7-day risk score is ${conv.score}/100.`, `يسجل ${city(conv.airportId).ar} أكثر التأخيرات اليوم (${conv.todayDelayed} رحلة مغادرة متأخرة، و${pct(conv.todayOtp)} في الموعد) بعد موجة غبار؛ وهو يتعافى ومؤشر خطره للأيام السبعة ${conv.score}/100.`),
      L(`Jeddah runs on time today (${pct(top.todayOtp)}) at ${pct(top.todayUtil)} of declared capacity, but forecast demand reaches ${pct(base.peakUtilisation)} on ${fmtDay(base.days[base.peakDay].date)}. Its risk score is ${top.score}/100.`, `تعمل جدة اليوم في موعدها (${pct(top.todayOtp)}) عند ${pct(top.todayUtil)} من الطاقة المعلنة، لكن الطلب المتوقع يصل إلى ${pct(base.peakUtilisation)} في ${fmtDay(base.days[base.peakDay].date, true)}. مؤشر خطرها ${top.score}/100.`),
      L(`Year to date the Kingdom is on a ${(nat.fit.annualGrowth * 100).toFixed(1)}% growth trend; 2026 closed at ${m(nat.years.find((y) => y.year === 2026)!.actual!)}M passengers (synthetic).`, `تسير المملكة منذ بداية العام على اتجاه نمو ${(nat.fit.annualGrowth * 100).toFixed(1)}%؛ وأغلق عام 2026 عند ${m(nat.years.find((y) => y.year === 2026)!.actual!)} مليون مسافر (مصطنع).`),
      L(`Madinah and Dammam keep operating above design capacity; that is a planning issue for Noura and Sarah rather than this week's risk.`, `يواصل مطارا المدينة والدمام العمل فوق الطاقة التصميمية؛ وهذه قضية تخطيط لنورة وسارة وليست خطر هذا الأسبوع.`),
    ],
    {
      metrics: [
        { label: L('Flights today', 'رحلات اليوم'), value: n0(flights) },
        { label: L('On-time departures', 'المغادرة في الموعد'), value: pct(otp), tone: otp > 0.8 ? 'positive' : 'warning' },
        { label: L('Highest emerging risk', 'أعلى خطر ناشئ'), value: L(`Jeddah · ${top.score}/100`, `جدة · ${top.score}/100`), tone: 'critical' },
      ],
      actions: [{ kind: 'open_airport', airportId: 'JED', label: L('Open Jeddah', 'فتح جدة') }, { kind: 'open_page', path: '/predict', label: L('Open the predictive view', 'فتح العرض التنبؤي') }],
      followUps: [q('Why should we prioritise Jeddah over Riyadh?', 'لماذا نعطي الأولوية لجدة على الرياض؟'), q('What will happen if we do not intervene?', 'ماذا سيحدث إذا لم نتدخل؟'), q('What can we do to prevent this?', 'ماذا يمكن أن نفعل لمنع ذلك؟')],
      specialists: ['orchestrator', 'airports', 'forecast'],
      tools: ['get_national_situation', 'forecast_cross_entity_risk'],
      evidence: ds('airports.ops_daily', 'airports.flight_schedule', 'airports.monthly_traffic'),
      memory: { intent: 'briefing_today', airportId: 'JED' },
    },
  )
}

function attention(ctx: ExpertContext): ExpertAnswer {
  const ranked = riskRanking().slice(0, 6)
  const conv = conventionalRanking()[0]
  const jed = ranked[0]
  const base = simulate()
  const breach = (base.firstBreachInHours ?? 0) - hoursFromClock(ctx)
  return answer(
    'attention',
    L(
      `Jeddah needs your attention first, even though today's report points at ${city(conv.airportId).en}. ${city(conv.airportId).en}'s delays are already happening and recovering; Jeddah's problem has not started yet: waits pass 60 minutes in about ${breach} hours and keep rising to the peak on ${fmtDay(base.days[base.peakDay].date)}.`,
      `تحتاج جدة انتباهك أولاً، رغم أن تقرير اليوم يشير إلى ${city(conv.airportId).ar}. تأخيرات ${city(conv.airportId).ar} حدثت بالفعل وهي في طور التعافي؛ أما مشكلة جدة فلم تبدأ بعد: يتجاوز الانتظار 60 دقيقة خلال نحو ${breach} ساعة ويستمر في الارتفاع حتى الذروة في ${fmtDay(base.days[base.peakDay].date, true)}.`,
    ),
    [
      ...ranked.slice(0, 3).map((r, i) =>
        L(
          `${i + 1}. ${city(r.airportId).en} · ${r.score}/100: ${[...r.contributions].sort((a, b) => b.points - a.points)[0].detail.en}${r.entities.length > 1 ? ` (${r.entities.length} organisations' data)` : ''}.`,
          `${i + 1}. ${city(r.airportId).ar} · ${r.score}/100: ${[...r.contributions].sort((a, b) => b.points - a.points)[0].detail.ar}${r.entities.length > 1 ? ` (بيانات ${r.entities.length === 2 ? 'جهتين' : `${r.entities.length} جهات`})` : ''}.`,
        ),
      ),
      L(`${city(conv.airportId).en} leads today's delays (${conv.todayDelayed}) but ranks lower on emerging risk (${conv.score}/100).`, `يتصدر ${city(conv.airportId).ar} تأخيرات اليوم (${conv.todayDelayed}) لكنه أقل في الخطر الناشئ (${conv.score}/100).`),
    ],
    {
      chart: {
        kind: 'bar',
        title: L('Emerging risk (7 days) vs delays today', 'الخطر الناشئ (7 أيام) مقابل تأخيرات اليوم'),
        x: ranked.map((r) => city(r.airportId)),
        series: [
          { key: 'risk', label: L('Risk score', 'مؤشر الخطر'), values: ranked.map((r) => r.score), unit: '' },
          { key: 'delays', label: L('Delayed departures today', 'رحلات متأخرة اليوم'), values: ranked.map((r) => r.todayDelayed), unit: '', axis: 'right' },
        ],
      },
      metrics: [{ label: L('Jeddah risk score', 'مؤشر خطر جدة'), value: `${jed.score}/100`, tone: 'critical' }],
      actions: [{ kind: 'open_airport', airportId: 'JED', label: L('Investigate Jeddah', 'التحقيق في جدة') }, { kind: 'run_investigation', label: L('Run the full team', 'تشغيل الفريق كاملاً') }],
      followUps: [q('Why should we prioritise Jeddah over Riyadh?', 'لماذا نعطي الأولوية لجدة على الرياض؟'), q('What risks are expected during the upcoming Hajj season?', 'ما أبرز المخاطر المتوقعة خلال موسم الحج؟'), q('What can we do to prevent this?', 'ماذا يمكن أن نفعل لمنع ذلك؟')],
      specialists: ['orchestrator', 'airports', 'forecast'],
      tools: ['rank_airports_by_risk'],
      evidence: ds('airports.ops_daily', 'airports.flight_schedule', 'matarat.maintenance_plan', 'sar.haramain_seats', 'motls.hajj_bus_plan', 'sal.gse_pool'),
      notes: [L('The risk score is a transparent weighted sum of seven factors for prioritisation, not a probability.', 'مؤشر الخطر مجموع مرجح شفاف لسبعة عوامل لتحديد الأولويات، وليس احتمالاً.')],
      memory: { intent: 'attention', airportId: 'JED' },
    },
  )
}

function whyJeddah(): ExpertAnswer {
  const j = riskOf('JED')
  const r = riskOf('RUH')
  const base = simulate()
  const factors = [...j.contributions].sort((a, b) => b.points - a.points)
  return answer(
    'why_jeddah',
    L(
      `Because Riyadh's problem is behind it and Jeddah's is ahead of it. Riyadh had ${r.todayDelayed} delayed departures today from a dust event that has cleared, and its capacity stays below ${pct(r.peakUtil + 0.005)} all week. Jeddah is on time today, but ${j.entities.length} organisations' data point the same way: demand rises to ${pct(base.peakUtilisation)} of capacity while capacity, rail seats and buses all fall short together.`,
      `لأن مشكلة الرياض أصبحت خلفها ومشكلة جدة أمامها. سجلت الرياض ${r.todayDelayed} رحلة مغادرة متأخرة اليوم بسبب موجة غبار انقضت، وتبقى دون ${pct(r.peakUtil + 0.005)} من طاقتها طوال الأسبوع. أما جدة فتعمل في موعدها اليوم، لكن بيانات ${j.entities.length} جهات تشير إلى الاتجاه نفسه: يرتفع الطلب إلى ${pct(base.peakUtilisation)} من الطاقة بينما تقصر الطاقة ومقاعد القطار والحافلات معاً.`,
    ),
    factors.slice(0, 4).map((c) => L(`${orgById(FACTORS[c.factor].owner).short.en} · ${c.detail.en}`, `${orgById(FACTORS[c.factor].owner).short.ar} · ${c.detail.ar}`)),
    {
      chart: {
        kind: 'bar',
        title: L('What drives each risk score', 'ما الذي يحرك كل مؤشر خطر'),
        x: factors.map((c) => FACTORS[c.factor].label),
        series: [
          { key: 'jed', label: L('Jeddah', 'جدة'), values: factors.map((c) => c.points), unit: '' },
          { key: 'ruh', label: L('Riyadh', 'الرياض'), values: factors.map((c) => r.contributions.find((x) => x.factor === c.factor)!.points), unit: '' },
        ],
        horizontal: true,
      },
      metrics: [
        { label: L('Jeddah risk', 'خطر جدة'), value: `${j.score}/100`, tone: 'critical' },
        { label: L('Riyadh risk', 'خطر الرياض'), value: `${r.score}/100` },
        { label: L('Riyadh delays today', 'تأخيرات الرياض اليوم'), value: String(r.todayDelayed), tone: 'warning' },
      ],
      insight: L('No single organisation sees this: each one’s own dashboard shows a manageable number. The risk only appears when the five datasets are joined on airport, station and hour.', 'لا تراه جهة واحدة بمفردها: لوحة كل جهة تعرض رقماً يمكن التعامل معه. ولا يظهر الخطر إلا عند ربط البيانات الخمس على المطار والمحطة والساعة.'),
      actions: [{ kind: 'open_page', path: '/ecosystem', label: L('Show the cross-entity view', 'عرض الصورة المشتركة بين الجهات') }],
      followUps: [q('What will happen if we do not intervene?', 'ماذا سيحدث إذا لم نتدخل؟'), q('What is the relationship between arrivals and SAR rail capacity?', 'ما العلاقة بين القادمين وطاقة قطار سار؟'), q('How does SAL cargo affect airport resources?', 'كيف يؤثر شحن سال على موارد المطار؟')],
      specialists: ['orchestrator', 'airports', 'mobility', 'cargo', 'readiness', 'forecast'],
      tools: ['forecast_cross_entity_risk', 'assess_airport_pressure'],
      evidence: ds(...j.contributions.filter((c) => c.points > 0).map((c) => FACTORS[c.factor].dataset), 'airports.ops_daily'),
      memory: { intent: 'why_jeddah', airportId: 'JED' },
    },
  )
}

function demandChart(base = simulate(), withBand = true): AnswerChart {
  const u = uncertainty()
  return {
    kind: 'line',
    title: L('Jeddah: forecast demand vs declared capacity (passengers a day)', 'جدة: الطلب المتوقع مقابل الطاقة المعلنة (مسافر يومياً)'),
    x: base.days.map((d) => L(fmtDay(d.date), fmtDay(d.date, true))),
    series: [
      { key: 'demand', label: L('Forecast demand (P50)', 'الطلب المتوقع (P50)'), values: base.days.map((d) => d.demand), unit: '' },
      { key: 'cap', label: L('Declared capacity', 'الطاقة المعلنة'), values: base.days.map((d) => d.capacity), unit: '' },
      ...(withBand ? [{ key: 'hi', label: L('P90', 'P90'), values: u.band.map((b) => b.hi), unit: '' }, { key: 'lo', label: L('P10', 'P10'), values: u.band.map((b) => b.lo), unit: '' }] : []),
    ],
  }
}

function hajjRisks(ctx: ExpertContext): ExpertAnswer {
  const base = simulate()
  const u = uncertainty()
  const peak = base.days[base.peakDay]
  const breach = (base.firstBreachInHours ?? 0) - hoursFromClock(ctx)
  return answer(
    'hajj_risks',
    L(
      `The main risk is a passenger processing breach at Jeddah in about ${breach} hours (likely range ${u.breachEarliest}–${u.breachLatest} h), peaking on ${fmtDay(peak.date)} at ${n0(peak.demand)} passengers against ${n0(peak.capacity)} of capacity: a gap of ${n0(base.peakGap)} a day. Four other pressures land in the same window and make it worse.`,
      `الخطر الرئيسي هو تجاوز طاقة معالجة المسافرين في جدة خلال نحو ${breach} ساعة (النطاق المرجح ${u.breachEarliest}–${u.breachLatest} ساعة)، وتبلغ الذروة في ${fmtDay(peak.date, true)} بـ${n0(peak.demand)} مسافر مقابل طاقة ${n0(peak.capacity)}: فجوة ${n0(base.peakGap)} يومياً. وتتزامن أربعة ضغوط أخرى في النافذة نفسها فتزيدها سوءاً.`,
    ),
    [
      L(`Matarat: e-gate and baggage-belt works remove ${n0(peak.maintenanceLoss)} passengers a day of capacity during the peak.`, `مطارات: أعمال البوابات الإلكترونية وسيور الأمتعة تخفض الطاقة بـ${n0(peak.maintenanceLoss)} مسافر يومياً خلال الذروة.`),
      L(`SAR: Haramain demand from the airport station reaches ${n0(peak.railDemand)} against ${n0(peak.railSeats)} seats.`, `سار: يصل الطلب على قطار الحرمين من محطة المطار إلى ${n0(peak.railDemand)} مقابل ${n0(peak.railSeats)} مقعد.`),
      L(`MoTLS: Hajj bus demand reaches ${n0(peak.busDemand)} against ${n0(peak.busSeats)} seats.`, `وزارة النقل: يصل الطلب على حافلات الحج إلى ${n0(peak.busDemand)} مقابل ${n0(peak.busSeats)} مقعد.`),
      L(`SAL: cargo peaks at ${n0(peak.cargoT)} t a day and shared ground equipment reaches ${pct(peak.peakGseUtil)}, slowing baggage.`, `سال: يبلغ الشحن ذروة ${n0(peak.cargoT)} طن يومياً وتصل المعدات المشتركة إلى ${pct(peak.peakGseUtil)}، مما يبطئ الأمتعة.`),
      L(`Passenger experience index falls from ${base.days[0].pxi} today to ${base.minPxi} without action.`, `ينخفض مؤشر تجربة المسافر من ${base.days[0].pxi} اليوم إلى ${base.minPxi} دون إجراء.`),
    ],
    {
      chart: demandChart(base),
      metrics: [
        { label: L('Peak utilisation', 'ذروة الإشغال'), value: L(`${pct(base.peakUtilisation)} (P10–P90 ${pct(u.peakUtilLo)}–${pct(u.peakUtilHi)})`, `${pct(base.peakUtilisation)} (P10–P90 ${pct(u.peakUtilLo)}–${pct(u.peakUtilHi)})`), tone: 'critical' },
        { label: L('Hours above the wait threshold', 'ساعات فوق حد الانتظار'), value: String(base.hoursOverStandard), tone: 'warning' },
      ],
      actions: [{ kind: 'open_simulator', scenarioId: 'none', label: L('Open the decision simulator', 'فتح محاكي القرار') }, { kind: 'run_investigation', label: L('Run the full team', 'تشغيل الفريق كاملاً') }],
      followUps: [q('What can we do to prevent this?', 'ماذا يمكن أن نفعل لمنع ذلك؟'), q('Evaluate the impact of increasing rail capacity by 20%', 'قيّم أثر زيادة طاقة القطار بنسبة 20%'), q('How accurate is the demand forecast?', 'ما مدى دقة توقعات الطلب؟')],
      specialists: ['orchestrator', 'airports', 'mobility', 'cargo', 'readiness', 'forecast'],
      tools: ['assess_airport_pressure', 'assess_rail_and_ground_mobility', 'assess_cargo_and_ground_handling', 'assess_infrastructure_readiness', 'forecast_cross_entity_risk'],
      evidence: ds('airports.flight_schedule', 'airports.passenger_processing', 'matarat.maintenance_plan', 'sar.haramain_seats', 'motls.hajj_bus_plan', 'sal.cargo_handling', 'sal.gse_pool'),
      notes: [L('The P10–P90 band widens by about 1.2 points a day of horizon.', 'يتسع نطاق P10–P90 بنحو 1.2 نقطة لكل يوم من الأفق.')],
      memory: { intent: 'hajj_risks', airportId: 'JED' },
    },
  )
}

function railRelation(): ExpertAnswer {
  const base = simulate()
  const rows = base.days
  const r = rows.reduce((a, b) => (b.railDemand / b.railSeats > a.railDemand / a.railSeats ? b : a))
  return answer(
    'rail_relation',
    L(
      `They move together with a lag of minutes: about 16% of arriving passengers board the Haramain train at the airport station, so every extra 10,000 arrivals needs about 1,600 more seats. Seats are fixed by the timetable at ${n0(r.railSeats)} a day, so rail runs short from ${fmtDay(rows.find((d) => d.railDemand > d.railSeats)!.date)} and peaks at ${pct(r.railDemand / r.railSeats)} on ${fmtDay(r.date)}.`,
      `يتحركان معاً بفارق دقائق: نحو 16% من القادمين يستقلون قطار الحرمين من محطة المطار، لذا تحتاج كل 10,000 قادم إضافي نحو 1,600 مقعد إضافي. المقاعد ثابتة بالجدول عند ${n0(r.railSeats)} يومياً، فيقصر القطار بدءاً من ${fmtDay(rows.find((d) => d.railDemand > d.railSeats)!.date, true)} ويبلغ ذروة ${pct(r.railDemand / r.railSeats)} في ${fmtDay(r.date, true)}.`,
    ),
    [
      L('Passengers who cannot board wait in the arrivals hall; above about 3,000 people waiting, the hall congests and slows processing too. That is how a rail gap becomes an airport problem.', 'ينتظر من لا يجد مقعداً في صالة القادمين؛ وعندما يتجاوز المنتظرون نحو 3,000 تزدحم الصالة وتتباطأ المعالجة أيضاً. هكذا تتحول فجوة القطار إلى مشكلة في المطار.'),
      L('Overnight (00:00–05:00) there are no trains, so rail passengers move to buses, adding to the bus gap.', 'لا توجد قطارات ليلاً (00:00–05:00)، فينتقل ركاب القطار إلى الحافلات مما يزيد فجوة الحافلات.'),
      L(`SAR can add services with 48 hours' notice, up to about a quarter above the seasonal timetable.`, 'يمكن لسار إضافة رحلات بإشعار 48 ساعة حتى نحو الربع فوق الجدول الموسمي.'),
    ],
    {
      chart: {
        kind: 'line',
        title: L('Jeddah arrivals and Haramain airport-station demand vs seats', 'القادمون إلى جدة والطلب على محطة المطار مقابل المقاعد'),
        x: rows.map((d) => L(fmtDay(d.date), fmtDay(d.date, true))),
        series: [
          { key: 'rd', label: L('Rail demand', 'الطلب على القطار'), values: rows.map((d) => d.railDemand), unit: '' },
          { key: 'rs', label: L('Rail seats', 'مقاعد القطار'), values: rows.map((d) => d.railSeats), unit: '' },
          { key: 'arr', label: L('Arrivals', 'القادمون'), values: rows.map((d) => d.arrivals), unit: '', axis: 'right', kind: 'bar' },
        ],
      },
      citations: lookupKnowledge('haramain extra services rolling stock 48 hours').slice(0, 1),
      actions: [{ kind: 'open_simulator', levers: { railPct: 20 }, label: L('Try +20% rail in the simulator', 'جرّب +20% للقطار في المحاكي') }],
      followUps: [q('Evaluate the impact of increasing rail capacity by 20%', 'قيّم أثر زيادة طاقة القطار بنسبة 20%'), q('Compare an airport-only intervention with a coordinated national response', 'قارن تدخل المطار فقط باستجابة وطنية منسقة')],
      specialists: ['orchestrator', 'mobility'],
      tools: ['assess_rail_and_ground_mobility'],
      evidence: ds('sar.haramain_seats', 'sar.station_demand', 'airports.flight_schedule', 'KB-RAIL-CAP'),
      memory: { intent: 'rail_relation', airportId: 'JED' },
    },
  )
}

function railScenario(question: string, prev?: ExpertTurnMemory): ExpertAnswer {
  const p = Math.min(40, parsePercent(question) ?? prev?.pct ?? 20)
  const base = simulate()
  const alt = simulate({ ...NO_LEVERS, railPct: p })
  const capped = p > LEVERS.railPct.max
  const peak = alt.days[alt.peakDay]
  return answer(
    'rail_scenario',
    L(
      `Adding ${capped ? `${LEVERS.railPct.max}% (the most SAR's rolling stock allows; ${p}% is not feasible)` : `${p}%`} Haramain capacity helps onward travel but does not solve Jeddah on its own. Rail seats rise to ${n0(peak.railSeats)} a day and the rail queue shrinks, yet processing waits still reach ${alt.maxWaitMin} minutes (from ${base.maxWaitMin}), because the binding constraint is inside the terminal and on the bus forecourt.`,
      `إضافة ${capped ? `${LEVERS.railPct.max}% (أقصى ما تسمح به عربات سار؛ ${p}% غير ممكنة)` : `${p}%`} من طاقة قطار الحرمين تساعد النقل اللاحق لكنها لا تحل مشكلة جدة بمفردها. ترتفع مقاعد القطار إلى ${n0(peak.railSeats)} يومياً ويتقلص طابور القطار، لكن انتظار المعالجة يبلغ ${alt.maxWaitMin} دقيقة (بدلاً من ${base.maxWaitMin})، لأن القيد الحاكم داخل الصالة وفي ساحة الحافلات.`,
    ),
    [
      L(`Experience index at worst: ${alt.minPxi} (from ${base.minPxi}).`, `مؤشر التجربة في أسوأ يوم: ${alt.minPxi} (بدلاً من ${base.minPxi}).`),
      L(`Longest onward wait: ${alt.maxOnwardWaitMin} min (from ${base.maxOnwardWaitMin}); buses remain the onward bottleneck.`, `أطول انتظار للنقل: ${alt.maxOnwardWaitMin} دقيقة (بدلاً من ${base.maxOnwardWaitMin})؛ وتبقى الحافلات عنق الزجاجة.`),
      L(`Estimated cost SAR ${alt.costSarM}M; services must be requested 48 hours ahead, so the decision is needed today.`, `التكلفة التقديرية ${alt.costSarM} مليون ريال؛ ويجب طلب الرحلات قبل 48 ساعة، فالقرار مطلوب اليوم.`),
      L('Rail works best as part of a coordinated package with processing staff and buses.', 'يعمل القطار بأفضل صورة ضمن حزمة منسقة مع موظفي المعالجة والحافلات.'),
    ],
    {
      chart: {
        kind: 'bar',
        title: L(`Effect of +${Math.min(p, LEVERS.railPct.max)}% Haramain capacity`, `أثر زيادة طاقة الحرمين +${Math.min(p, LEVERS.railPct.max)}%`),
        x: [L('Max processing wait (min)', 'أقصى انتظار للمعالجة (د)'), L('Max onward wait (min)', 'أقصى انتظار للنقل (د)'), L('Experience index (worst day)', 'مؤشر التجربة (أسوأ يوم)')],
        series: [
          { key: 'base', label: L('No intervention', 'دون تدخل'), values: [base.maxWaitMin, base.maxOnwardWaitMin, base.minPxi], unit: '' },
          { key: 'alt', label: L(`Rail +${Math.min(p, LEVERS.railPct.max)}%`, `القطار +${Math.min(p, LEVERS.railPct.max)}%`), values: [alt.maxWaitMin, alt.maxOnwardWaitMin, alt.minPxi], unit: '' },
        ],
      },
      actions: [{ kind: 'open_simulator', levers: { railPct: Math.min(p, LEVERS.railPct.max) }, label: L('Open in the simulator', 'فتح في المحاكي') }],
      followUps: [q('What is the best combination of feasible interventions?', 'ما أفضل مزيج من التدخلات الممكنة؟'), q('Compare an airport-only intervention with a coordinated national response', 'قارن تدخل المطار فقط باستجابة وطنية منسقة')],
      specialists: ['orchestrator', 'mobility', 'simulation'],
      tools: ['simulate_interventions'],
      evidence: ds('sar.haramain_seats', 'airports.passenger_processing', 'motls.hajj_bus_plan', 'KB-RAIL-CAP'),
      citations: lookupKnowledge('haramain extra services rolling stock').slice(0, 1),
      memory: { intent: 'rail_scenario', airportId: 'JED', pct: p },
    },
  )
}

function scenarioChart(ids: ScenarioId[]): AnswerChart {
  const rs = ids.map((id) => runScenario(id))
  return {
    kind: 'bar',
    title: L('Worst waits by scenario (minutes)', 'أسوأ انتظار حسب السيناريو (دقائق)'),
    x: ids.map((id) => SCENARIO_LABEL[id]),
    series: [
      { key: 'wait', label: L('Processing wait', 'انتظار المعالجة'), values: rs.map((r) => r.maxWaitMin), unit: ' min' },
      { key: 'onward', label: L('Onward wait', 'انتظار النقل'), values: rs.map((r) => r.maxOnwardWaitMin), unit: ' min' },
    ],
    refs: [{ value: WAIT_STANDARD_MIN, label: L('Threshold', 'الحد') }],
  }
}

function noIntervention(ctx: ExpertContext): ExpertAnswer {
  const base = simulate()
  const breach = (base.firstBreachInHours ?? 0) - hoursFromClock(ctx)
  return answer(
    'no_intervention',
    L(
      `Without intervention, Jeddah's processing waits pass 60 minutes in about ${breach} hours and reach about ${base.maxWaitMin} minutes at the peak. Over the nine days, ${base.hoursOverStandard} hours run above the threshold and about ${n0(base.displaced)} passengers end up on flights that airlines retime or rebook because the terminal cannot absorb them.`,
      `دون تدخل، يتجاوز انتظار المعالجة في جدة 60 دقيقة خلال نحو ${breach} ساعة ويصل إلى نحو ${base.maxWaitMin} دقيقة في الذروة. وعلى مدى تسعة أيام، تمضي ${base.hoursOverStandard} ساعة فوق الحد، وينتهي نحو ${n0(base.displaced)} مسافر على رحلات تعيد الناقلات جدولتها أو حجزها لأن الصالة لا تستوعبهم.`,
    ),
    [
      L(`At the peak, up to ${n0(base.peakHeld)} passengers are held on aircraft at stands or on delayed departures at the same time.`, `في الذروة، يُحتجز حتى ${n0(base.peakHeld)} مسافر في الطائرات على المواقف أو على رحلات مغادرة متأخرة في الوقت نفسه.`),
      L(`Onward waits reach ${base.maxOnwardWaitMin} minutes on the bus forecourt.`, `يصل انتظار النقل إلى ${base.maxOnwardWaitMin} دقيقة في ساحة الحافلات.`),
      L(`The experience index falls from ${base.days[0].pxi} to ${base.minPxi}; complaints would follow within days.`, `ينخفض مؤشر التجربة من ${base.days[0].pxi} إلى ${base.minPxi}؛ وستتبعه الشكاوى خلال أيام.`),
      L('Today’s conventional report would show the problem only once it is happening: on-time performance at Jeddah stays above 85% until the queues are already in the terminal.', 'لن يظهر التقرير التقليدي المشكلة إلا عند حدوثها: يبقى الانضباط في جدة فوق 85% حتى تصبح الطوابير داخل الصالة.'),
    ],
    {
      chart: {
        kind: 'line',
        title: L('Jeddah: worst processing wait each day without intervention (minutes)', 'جدة: أسوأ انتظار للمعالجة يومياً دون تدخل (دقائق)'),
        x: base.days.map((d) => L(fmtDay(d.date), fmtDay(d.date, true))),
        series: [
          { key: 'wait', label: L('Worst wait', 'أسوأ انتظار'), values: base.days.map((d) => d.peakWaitMin), unit: ' min' },
          { key: 'pxi', label: L('Experience index', 'مؤشر التجربة'), values: base.days.map((d) => d.pxi), unit: '', axis: 'right' },
        ],
        refs: [{ value: WAIT_STANDARD_MIN, label: L('Threshold', 'الحد') }],
      },
      actions: [{ kind: 'open_simulator', scenarioId: 'none', label: L('Open the decision simulator', 'فتح محاكي القرار') }],
      followUps: [q('What can we do to prevent this?', 'ماذا يمكن أن نفعل لمنع ذلك؟'), q('Prepare a coordinated national action plan', 'أعد خطة عمل وطنية منسقة')],
      specialists: ['orchestrator', 'forecast', 'simulation'],
      tools: ['simulate_interventions'],
      evidence: ds('airports.passenger_processing', 'airports.flight_schedule', 'sar.haramain_seats', 'motls.hajj_bus_plan'),
      notes: [L('Queues are modelled as a fluid queue; beyond two hours of queue, aircraft are held and part of the demand is retimed each hour.', 'تُنمذج الطوابير كطابور سائل؛ وبعد ساعتين من الانتظار تُحتجز الطائرات ويُعاد جدولة جزء من الطلب كل ساعة.')],
      memory: { intent: 'no_intervention', airportId: 'JED' },
    },
  )
}

function compareInterventions(): ExpertAnswer {
  const ids: ScenarioId[] = ['none', 'airport', 'rail', 'coordinated', 'optimized']
  const r = Object.fromEntries(ids.map((id) => [id, runScenario(id)])) as Record<ScenarioId, ReturnType<typeof runScenario>>
  return answer(
    'compare_interventions',
    L(
      `An airport-only response moves the problem rather than solving it: faster processing pushes more passengers onto the forecourt, so onward waits rise to ${r.airport.maxOnwardWaitMin} minutes and the experience index falls to ${r.airport.minPxi}. A coordinated response across airports, SAR, MoTLS, SAL and Matarat brings processing waits down to ${r.coordinated.maxWaitMin} minutes, and the AI-optimised package meets both thresholds (${r.optimized.maxWaitMin} and ${r.optimized.maxOnwardWaitMin} min) for SAR ${r.optimized.costSarM}M.`,
      `استجابة المطار وحده تنقل المشكلة بدلاً من حلها: المعالجة الأسرع تدفع مزيداً من المسافرين إلى الساحة فيرتفع انتظار النقل إلى ${r.airport.maxOnwardWaitMin} دقيقة وينخفض مؤشر التجربة إلى ${r.airport.minPxi}. أما الاستجابة المنسقة بين المطارات وسار ووزارة النقل وسال ومطارات فتخفض انتظار المعالجة إلى ${r.coordinated.maxWaitMin} دقيقة، والحزمة المحسنة بالذكاء الاصطناعي تحقق الحدين معاً (${r.optimized.maxWaitMin} و${r.optimized.maxOnwardWaitMin} دقيقة) بتكلفة ${r.optimized.costSarM} مليون ريال.`,
    ),
    ids.map((id) => L(`${SCENARIO_LABEL[id].en}: processing ${r[id].maxWaitMin} min · onward ${r[id].maxOnwardWaitMin} min · experience ${r[id].minPxi} · SAR ${r[id].costSarM}M`, `${SCENARIO_LABEL[id].ar}: المعالجة ${r[id].maxWaitMin} د · النقل ${r[id].maxOnwardWaitMin} د · التجربة ${r[id].minPxi} · ${r[id].costSarM} مليون ريال`)),
    {
      chart: scenarioChart(ids),
      actions: [{ kind: 'open_simulator', scenarioId: 'coordinated', label: L('Compare in the simulator', 'قارن في المحاكي') }],
      followUps: [q('What is the best combination of feasible interventions?', 'ما أفضل مزيج من التدخلات الممكنة؟'), q('Prepare a coordinated national action plan', 'أعد خطة عمل وطنية منسقة')],
      specialists: ['orchestrator', 'simulation', 'validation'],
      tools: ['simulate_interventions'],
      evidence: ds('airports.passenger_processing', 'sar.haramain_seats', 'motls.hajj_bus_plan', 'sal.gse_pool', 'matarat.maintenance_plan'),
      notes: [L('Each system keeps its own constraint: rail seats cannot absorb bus demand and vice versa.', 'يحتفظ كل نظام بقيوده: مقاعد القطار لا تستوعب الطلب على الحافلات والعكس.')],
      memory: { intent: 'compare_interventions', airportId: 'JED' },
    },
  )
}

function leverLines(lv: HajjLevers): Bilingual[] {
  return (Object.keys(LEVERS) as LeverKey[])
    .filter((k) => Number(lv[k]) > 0)
    .map((k) => {
      const v = Number(lv[k])
      const val = typeof lv[k] === 'boolean' ? '' : ` ${k === 'extraBuses' ? `+${n0(v)}/day` : `+${v}%`}`
      const valAr = typeof lv[k] === 'boolean' ? '' : ` ${k === 'extraBuses' ? `+${n0(v)}/يوم` : `+${v}%`}`
      return L(`${orgById(LEVERS[k].owner).short.en} · ${LEVERS[k].label.en}${val}`, `${orgById(LEVERS[k].owner).short.ar} · ${LEVERS[k].label.ar}${valAr}`)
    })
}

function bestCombo(): ExpertAnswer {
  const o = optimize()
  const base = simulate()
  const coord = runScenario('coordinated')
  return answer(
    'best_combo',
    L(
      `The best feasible package combines ${leverLines(o.levers).length} measures from ${o.result.stakeholders.length} organisations. It keeps the worst processing wait at ${o.result.maxWaitMin} minutes and onward waits at ${o.result.maxOnwardWaitMin} minutes for an estimated SAR ${o.result.costSarM}M, cheaper than the hand-built coordinated plan (SAR ${coord.costSarM}M), which still leaves ${coord.hoursOverStandard} hours above the threshold.`,
      `أفضل حزمة ممكنة تجمع ${leverLines(o.levers).length} إجراءات من ${o.result.stakeholders.length} جهات. تبقي أسوأ انتظار للمعالجة عند ${o.result.maxWaitMin} دقيقة وانتظار النقل عند ${o.result.maxOnwardWaitMin} دقيقة بتكلفة تقديرية ${o.result.costSarM} مليون ريال، أقل من الخطة المنسقة المعدة يدوياً (${coord.costSarM} مليون ريال) التي تترك ${coord.hoursOverStandard} ساعة فوق الحد.`,
    ),
    [...leverLines(o.levers), L(`Searched ${n0(o.evaluated)} feasible combinations against every lever's range, lead time and cost.`, `بحثت ${n0(o.evaluated)} تركيبة ممكنة مقابل نطاق كل رافعة ومهلتها وتكلفتها.`)],
    {
      chart: scenarioChart(['none', 'coordinated', 'optimized']),
      metrics: [
        { label: L('Passengers protected from retiming', 'مسافرون محميون من إعادة الجدولة'), value: n0(base.displaced - o.result.displaced), tone: 'positive' },
        { label: L('Experience index (worst day)', 'مؤشر التجربة (أسوأ يوم)'), value: `${base.minPxi} → ${o.result.minPxi}`, tone: 'positive' },
      ],
      insight: L('Recommendations only: each measure is approved by its accountable organisation before anything changes in operations.', 'توصيات فقط: تعتمد كل جهة مسؤولة إجراءها قبل أي تغيير في العمليات.'),
      actions: [{ kind: 'open_simulator', scenarioId: 'optimized', label: L('Open the package in the simulator', 'فتح الحزمة في المحاكي') }, { kind: 'run_investigation', label: L('Prepare the action plan with the team', 'إعداد خطة العمل مع الفريق') }],
      followUps: [q('Prepare a coordinated national action plan', 'أعد خطة عمل وطنية منسقة'), q('Generate a board-level executive report', 'أعد تقريراً تنفيذياً لمجلس الإدارة')],
      specialists: ['orchestrator', 'simulation', 'validation'],
      tools: ['simulate_interventions', 'validate_plan'],
      evidence: ds('airports.passenger_processing', 'sar.haramain_seats', 'motls.hajj_bus_plan', 'sal.gse_pool', 'matarat.maintenance_plan', 'KB-HAJJ-COORD'),
      citations: lookupKnowledge('approval human actions governance').slice(0, 1),
      scopePatch: { scenarioId: 'optimized' },
      memory: { intent: 'best_combo', airportId: 'JED' },
    },
  )
}

function actionPlan(run: AgentRun | undefined, intent: 'action_plan' | 'board_report'): ExpertAnswer {
  const plan = run?.outputs.brief
  const o = optimize()
  const base = simulate()
  const owners = [...new Set(o.result.stakeholders)]
  const board = intent === 'board_report'
  return answer(
    intent,
    board
      ? L(
          `Board summary: conventional reporting shows a normal day, but the integrated data shows Jeddah heading for a ${pct(base.peakUtilisation)} capacity peak with waits above an hour. A validated ${owners.length}-organisation package prevents it for about SAR ${o.result.costSarM}M. The full report is ready in the Briefing Center in Arabic and English.`,
          `ملخص لمجلس الإدارة: تُظهر التقارير التقليدية يوماً طبيعياً، لكن البيانات المتكاملة تُظهر جدة متجهة إلى ذروة ${pct(base.peakUtilisation)} من طاقتها مع انتظار يتجاوز الساعة. حزمة تم التحقق منها تضم ${owners.length} جهات تمنع ذلك بنحو ${o.result.costSarM} مليون ريال. التقرير الكامل جاهز في مركز الإحاطات بالعربية والإنجليزية.`,
        )
      : L(
          `The coordinated national action plan${plan ? ` ${plan.id}` : ''} is ready: ${(plan?.actions.length ?? leverLines(o.levers).length + 1)} actions across ${owners.length} organisations, each with an owner, priority and deadline, validated against every constraint. It keeps Jeddah within the 60-minute thresholds through the peak for about SAR ${o.result.costSarM}M.`,
          `خطة العمل الوطنية المنسقة${plan ? ` ${plan.id}` : ''} جاهزة: ${(plan?.actions.length ?? leverLines(o.levers).length + 1)} إجراءات بين ${owners.length} جهات، لكل منها مسؤول وأولوية وموعد، وتم التحقق منها مقابل جميع القيود. وتبقي جدة ضمن حد الستين دقيقة خلال الذروة بنحو ${o.result.costSarM} مليون ريال.`,
        ),
    plan ? plan.actions.slice(0, 6).map((a) => L(`${a.priority} · ${orgById(a.owner).short.en} · ${a.action.en} (within ${a.byHours} h)`, `${a.priority} · ${orgById(a.owner).short.ar} · ${a.action.ar} (خلال ${a.byHours} ساعة)`)) : leverLines(o.levers),
    {
      metrics: [
        { label: L('Organisations', 'الجهات'), value: String(owners.length) },
        { label: L('Estimated cost', 'التكلفة التقديرية'), value: `SAR ${o.result.costSarM}M` },
        { label: L('Worst wait', 'أسوأ انتظار'), value: `${base.maxWaitMin} → ${o.result.maxWaitMin} min`, tone: 'positive' },
      ],
      actions: [{ kind: 'open_page', path: '/briefs', label: L('Open the Briefing Center', 'فتح مركز الإحاطات') }],
      followUps: [q('Who needs to approve?', 'من يجب أن يعتمد الخطة؟'), q('How does this work on Cloudera?', 'كيف يعمل هذا على كلاوديرا؟')],
      specialists: ['orchestrator', 'airports', 'mobility', 'cargo', 'readiness', 'forecast', 'simulation', 'validation', 'briefing'],
      tools: ['build_action_plan', 'validate_plan'],
      evidence: plan?.evidence ?? ds('airports.passenger_processing', 'sar.haramain_seats', 'motls.hajj_bus_plan', 'sal.gse_pool', 'matarat.maintenance_plan'),
      insight: L('All operational actions remain subject to approval by the accountable organisation.', 'تبقى جميع الإجراءات التشغيلية خاضعة لاعتماد الجهة المسؤولة.'),
      memory: { intent, airportId: 'JED' },
    },
  )
}

function visionTrack(): ExpertAnswer {
  const p = nationalProjection()
  const cap = nationalCapacity()
  const target = PUBLISHED.targets2030.passengersM
  const cap2030 = cap.find((c) => c.year === 2030)!
  const years = p.years.filter((y) => y.year >= 2022)
  return answer(
    'vision_track',
    L(
      `Not on the current trajectory. The forecast model projects about ${m(p.p50_2030)}M passengers in 2030 (80% range ${m(p.p10_2030)}–${m(p.p90_2030)}M) against the published target of ${target}M. Reaching it needs about ${(p.requiredCagr * 100).toFixed(0)}% growth a year from 2026, roughly double the ${(p.fit.annualGrowth * 100).toFixed(1)}% trend, and capacity, not demand, becomes the binding limit first.`,
      `ليس على المسار الحالي. يتوقع النموذج نحو ${m(p.p50_2030)} مليون مسافر في 2030 (النطاق 80%: ${m(p.p10_2030)}–${m(p.p90_2030)} مليون) مقابل المستهدف المنشور ${target} مليون. ويتطلب بلوغه نمواً سنوياً بنحو ${(p.requiredCagr * 100).toFixed(0)}% من 2026، أي قرابة ضعف الاتجاه البالغ ${(p.fit.annualGrowth * 100).toFixed(1)}%، وتصبح الطاقة لا الطلب القيد الحاكم أولاً.`,
    ),
    [
      L(`2025 closed at ${PUBLISHED.results2025.passengersM}M passengers (published); 2026 at ${m(p.years.find((y) => y.year === 2026)!.actual!)}M (synthetic).`, `أغلق 2025 عند ${PUBLISHED.results2025.passengersM} مليون مسافر (منشور)؛ و2026 عند ${m(p.years.find((y) => y.year === 2026)!.actual!)} مليون (مصطنع).`),
      L(`With every programme in the pipeline on schedule, design capacity reaches about ${m(cap2030.capacity)}M by 2030, still short of ${target}M.`, `مع تنفيذ جميع البرامج في موعدها تبلغ الطاقة التصميمية نحو ${m(cap2030.capacity)} مليون بحلول 2030، وهي دون ${target} مليون.`),
      L(`International destinations: ${PUBLISHED.results2025.intlDestinations} in 2025 against a target of ${PUBLISHED.targets2030.destinations}.`, `الوجهات الدولية: ${PUBLISHED.results2025.intlDestinations} في 2025 مقابل مستهدف ${PUBLISHED.targets2030.destinations}.`),
      L('The levers that move the trajectory most are new capacity at Riyadh (King Salman International), Jeddah and the tourism gateways, plus new international routes.', 'أكثر الروافع تأثيراً في المسار: طاقة جديدة في الرياض (مطار الملك سلمان الدولي) وجدة والمنافذ السياحية، إضافة إلى مسارات دولية جديدة.'),
    ],
    {
      chart: {
        kind: 'line',
        title: L('National passengers (millions): actual, forecast and the 2030 target', 'المسافرون على المستوى الوطني (ملايين): الفعلي والمتوقع ومستهدف 2030'),
        x: years.map((y) => L(String(y.year), String(y.year))),
        series: [
          { key: 'act', label: L('Actual', 'الفعلي'), values: years.map((y) => (y.actual ? +(y.actual / 1e6).toFixed(1) : null)), unit: 'M' },
          { key: 'fc', label: L('Forecast (P50)', 'المتوقع (P50)'), values: years.map((y) => (y.p50 ? +(y.p50 / 1e6).toFixed(1) : y.year === 2026 ? +(y.actual! / 1e6).toFixed(1) : null)), unit: 'M' },
          { key: 'cap', label: L('Design capacity', 'الطاقة التصميمية'), values: years.map((y) => { const c = cap.find((x) => x.year === y.year); return c ? +(c.capacity / 1e6).toFixed(1) : null }), unit: 'M' },
        ],
        refs: [{ value: target, label: L('Target', 'المستهدف') }],
      },
      metrics: [
        { label: L('2030 forecast (P50)', 'توقع 2030 (P50)'), value: `${m(p.p50_2030)}M`, tone: 'warning' },
        { label: L('Published 2030 target', 'المستهدف المنشور 2030'), value: `${target}M` },
        { label: L('Backtest error (MAPE)', 'خطأ الاختبار الرجعي (MAPE)'), value: `${(p.mape * 100).toFixed(1)}%` },
      ],
      citations: lookupKnowledge('vision 2030 target 330 passengers strategy').filter((c) => c.kind === 'official').slice(0, 1),
      actions: [{ kind: 'open_page', path: '/strategy', label: L('Open Vision 2030 intelligence', 'فتح ذكاء رؤية 2030') }],
      followUps: [q('Which airports will reach their capacity limits before 2030?', 'أي المطارات ستصل إلى حدود طاقتها قبل 2030؟'), q('What is the impact of accelerating King Salman International Airport?', 'ما أثر تسريع مطار الملك سلمان الدولي؟'), q('Where should we prioritise future infrastructure investments?', 'أين نعطي الأولوية لاستثمارات البنية التحتية؟')],
      specialists: ['orchestrator', 'forecast', 'readiness'],
      tools: ['forecast_national_demand', 'national_capacity_outlook'],
      evidence: ds('airports.monthly_traffic', 'matarat.capital_projects', 'gaca.strategic_kpis', 'PUB-SAS'),
      notes: [L('Targets and 2023–2025 totals are published figures; everything else is synthetic.', 'المستهدفات وإجماليات 2023–2025 أرقام منشورة؛ وكل ما عداها مصطنع.'), L('Model: log-linear trend with month, Hajj and Ramadan effects, fitted by least squares on 2023 onwards.', 'النموذج: اتجاه لوغاريتمي خطي مع آثار الشهر والحج ورمضان، مُقدّر بالمربعات الصغرى من 2023.')],
      memory: { intent: 'vision_track' },
    },
  )
}

function capacityLimits(): ExpertAnswer {
  const o = airportOutlook().filter((a) => a.pax2026 > 1e6)
  const already = o.filter((a) => a.breachYear === 2026)
  const soon = o.filter((a) => a.breachYear && a.breachYear > 2026).sort((a, b) => a.breachYear! - b.breachYear!)
  const top = [...o].sort((a, b) => b.utilisation2030 - a.utilisation2030).slice(0, 8)
  return answer(
    'capacity_limits',
    L(
      `${already.length} major airports are already above design capacity: ${already.map((a) => city(a.airportId).en).join(', ')}. ${soon.length ? `${soon.map((a) => `${city(a.airportId).en} (${a.breachYear})`).join(', ')} reach it before 2030.` : ''} The most stretched in 2030 even after planned projects is ${city(top[0].airportId).en} at ${pct(top[0].utilisation2030)}.`,
      `${already.length} مطارات رئيسية تعمل بالفعل فوق طاقتها التصميمية: ${already.map((a) => city(a.airportId).ar).join('، ')}. ${soon.length ? `وتصل إليها قبل 2030: ${soon.map((a) => `${city(a.airportId).ar} (${a.breachYear})`).join('، ')}.` : ''} والأكثر ضغطاً في 2030 حتى بعد المشاريع المخططة ${city(top[0].airportId).ar} عند ${pct(top[0].utilisation2030)}.`,
    ),
    top.slice(0, 4).map((a) => L(`${city(a.airportId).en}: ${pct(a.utilisation2026)} of annual design capacity in 2026 → ${pct(a.utilisation2030)} in 2030 (growth ${(a.growth * 100).toFixed(1)}% a year)`, `${city(a.airportId).ar}: ${pct(a.utilisation2026)} من الطاقة التصميمية السنوية في 2026 ← ${pct(a.utilisation2030)} في 2030 (نمو ${(a.growth * 100).toFixed(1)}% سنوياً)`)),
    {
      chart: {
        kind: 'bar',
        title: L('Demand as a share of design capacity, 2026 and 2030', 'الطلب كنسبة من الطاقة التصميمية، 2026 و2030'),
        x: top.map((a) => city(a.airportId)),
        series: [
          { key: 'u26', label: L('2026', '2026'), values: top.map((a) => Math.round(a.utilisation2026 * 100)), unit: '%' },
          { key: 'u30', label: L('2030 (with planned projects)', '2030 (مع المشاريع المخططة)'), values: top.map((a) => Math.round(a.utilisation2030 * 100)), unit: '%' },
        ],
        refs: [{ value: 100, label: L('Design capacity', 'الطاقة التصميمية') }],
      },
      actions: [{ kind: 'open_page', path: '/strategy', label: L('Open the capacity outlook', 'فتح توقعات الطاقة') }],
      followUps: [q('Where should we prioritise future infrastructure investments?', 'أين نعطي الأولوية لاستثمارات البنية التحتية؟'), q('What is the impact of accelerating King Salman International Airport?', 'ما أثر تسريع مطار الملك سلمان الدولي؟')],
      specialists: ['orchestrator', 'forecast', 'readiness'],
      tools: ['airport_capacity_outlook'],
      evidence: ds('airports.monthly_traffic', 'matarat.capital_projects'),
      memory: { intent: 'capacity_limits' },
    },
  )
}

function projectValue() {
  const base = nationalCapacity()
  return PROJECTS.map((p) => {
    const acc = nationalCapacity({ [p.id]: -p.maxAccelerationYears })
    const gained = acc.reduce((s, y, i) => s + (y.served - base[i].served), 0)
    const o = airportOutlook().find((a) => a.airportId === p.airportId)!
    // Passengers the project serves in 2030 that would otherwise be spilled.
    const unlocked2030 = Math.min(p.addsCapacityM * 1e6 * 1.25, Math.max(0, o.demandByYear[2030] - (o.capacityByYear[2030] - p.addsCapacityM * 1e6) * 1.25))
    return { p, gained, unlocked2030, perB: unlocked2030 / p.capexSarB }
  })
}

function investPriority(): ExpertAnswer {
  const v = projectValue().sort((a, b) => b.perB - a.perB)
  return answer(
    'invest_priority',
    L(
      `Prioritise where demand already exceeds capacity and each riyal unlocks the most passengers: ${v.slice(0, 3).map((x) => x.p.name.en).join(', ')} lead on passengers served in 2030 per SAR billion. King Salman International is the largest single lever by volume and should stay on its critical path.`,
      `أعطِ الأولوية حيث يتجاوز الطلب الطاقة بالفعل وحيث يستوعب كل ريال أكبر عدد من المسافرين: ${v.slice(0, 3).map((x) => x.p.name.ar).join('، ')} تتصدر من حيث المسافرين المخدومين في 2030 لكل مليار ريال. ويبقى مطار الملك سلمان الدولي أكبر رافعة منفردة من حيث الحجم ويجب الحفاظ على مساره الحرج.`,
    ),
    v.slice(0, 5).map((x) => L(`${x.p.name.en}: ${m(x.unlocked2030)}M passengers in 2030 · SAR ${x.p.capexSarB}B · ${(x.perB / 1e6).toFixed(2)}M per SAR B`, `${x.p.name.ar}: ${m(x.unlocked2030)} مليون مسافر في 2030 · ${x.p.capexSarB} مليار ريال · ${(x.perB / 1e6).toFixed(2)} مليون لكل مليار`)),
    {
      chart: {
        kind: 'bar',
        title: L('Passengers served in 2030 per SAR billion (millions)', 'المسافرون المخدومون في 2030 لكل مليار ريال (ملايين)'),
        x: v.map((x) => x.p.name),
        series: [{ key: 'v', label: L('M passengers per SAR B', 'مليون مسافر لكل مليار ريال'), values: v.map((x) => +(x.perB / 1e6).toFixed(2)), unit: '' }],
        horizontal: true,
      },
      citations: lookupKnowledge('investment priority capacity projects').slice(0, 1),
      actions: [{ kind: 'open_page', path: '/strategy', label: L('Simulate project timing', 'محاكاة توقيت المشاريع') }],
      followUps: [q('What is the impact of accelerating King Salman International Airport?', 'ما أثر تسريع مطار الملك سلمان الدولي؟'), q('Are we on track to achieve 330 million annual passengers by 2030?', 'هل نحن على المسار لتحقيق 330 مليون مسافر بحلول 2030؟')],
      specialists: ['orchestrator', 'forecast', 'readiness'],
      tools: ['airport_capacity_outlook', 'project_portfolio'],
      evidence: ds('matarat.capital_projects', 'airports.monthly_traffic', 'KB-CAPEX-PRIORITY'),
      notes: [L('Project capacities, dates and costs are illustrative assumptions.', 'طاقات المشاريع ومواعيدها وتكاليفها افتراضات توضيحية.')],
      memory: { intent: 'invest_priority' },
    },
  )
}

function accelerateProject(question: string): ExpertAnswer {
  const id = parseProject(question) ?? 'PRJ-KSIA-1'
  const p = PROJECTS.find((x) => x.id === id)!
  const base = nationalCapacity()
  const accY = Math.max(1, p.maxAccelerationYears)
  const acc = nationalCapacity({ [id]: -accY })
  const del = nationalCapacity({ [id]: +1 })
  const gain = acc.reduce((s, y, i) => s + (y.served - base[i].served), 0)
  const loss = del.reduce((s, y, i) => s + (base[i].served - y.served), 0)
  return answer(
    'accelerate_project',
    L(
      `Bringing ${p.name.en} forward by ${accY} year${accY > 1 ? 's' : ''} (from ${p.plannedYear} to ${p.plannedYear - accY}) lets the network serve about ${m(gain)}M more passengers before 2031; a one-year delay would cost about ${m(loss)}M. ${p.maxAccelerationYears === 0 ? 'The programme has no realistic acceleration margin, so this is an upper bound.' : ''}`,
      `تقديم ${p.name.ar} بمقدار ${accY} سنة (من ${p.plannedYear} إلى ${p.plannedYear - accY}) يتيح للشبكة خدمة نحو ${m(gain)} مليون مسافر إضافي قبل 2031؛ بينما يكلف تأخيره سنة واحدة نحو ${m(loss)} مليون. ${p.maxAccelerationYears === 0 ? 'لا يملك البرنامج هامش تسريع واقعياً، فهذا حد أعلى.' : ''}`,
    ),
    [
      L(`Adds ${p.addsCapacityM}M passengers a year at ${city(p.airportId).en}; investment SAR ${p.capexSarB}B (illustrative).`, `يضيف ${p.addsCapacityM} مليون مسافر سنوياً في ${city(p.airportId).ar}؛ باستثمار ${p.capexSarB} مليار ريال (توضيحي).`),
      L(`National design capacity in ${p.plannedYear - accY}: ${m(base.find((y) => y.year === p.plannedYear - accY)?.capacity ?? 0)}M → ${m(acc.find((y) => y.year === p.plannedYear - accY)?.capacity ?? 0)}M.`, `الطاقة التصميمية الوطنية في ${p.plannedYear - accY}: ${m(base.find((y) => y.year === p.plannedYear - accY)?.capacity ?? 0)} ← ${m(acc.find((y) => y.year === p.plannedYear - accY)?.capacity ?? 0)} مليون.`),
      L('Acceleration needs contractor capacity and early operational readiness (systems, staffing, airline moves); those are the delivery risks to manage.', 'يتطلب التسريع طاقة المقاولين وجاهزية تشغيلية مبكرة (الأنظمة والتوظيف ونقل الناقلين)؛ وهذه مخاطر التنفيذ التي يجب إدارتها.'),
    ],
    {
      chart: {
        kind: 'line',
        title: L('Passengers the network can serve (millions)', 'المسافرون الذين يمكن للشبكة خدمتهم (ملايين)'),
        x: base.map((y) => L(String(y.year), String(y.year))),
        series: [
          { key: 'base', label: L('As planned', 'كما هو مخطط'), values: base.map((y) => +(y.served / 1e6).toFixed(1)), unit: 'M' },
          { key: 'acc', label: L(`${accY} year earlier`, `أبكر بـ${accY} سنة`), values: acc.map((y) => +(y.served / 1e6).toFixed(1)), unit: 'M' },
          { key: 'del', label: L('One year later', 'متأخر سنة'), values: del.map((y) => +(y.served / 1e6).toFixed(1)), unit: 'M' },
        ],
      },
      actions: [{ kind: 'open_page', path: '/strategy', label: L('Open the project simulator', 'فتح محاكي المشاريع') }],
      followUps: [q('Where should we prioritise future infrastructure investments?', 'أين نعطي الأولوية لاستثمارات البنية التحتية؟'), q('Are we on track to achieve 330 million annual passengers by 2030?', 'هل نحن على المسار لتحقيق 330 مليون مسافر بحلول 2030؟')],
      specialists: ['orchestrator', 'forecast', 'readiness'],
      tools: ['national_capacity_outlook'],
      evidence: ds('matarat.capital_projects', 'airports.monthly_traffic'),
      notes: [L('Served passengers are capped at 125% of each airport’s design capacity.', 'المسافرون المخدومون محدودون بـ125% من الطاقة التصميمية لكل مطار.')],
      memory: { intent: 'accelerate_project' },
    },
  )
}

function connectivity(): ExpertAnswer {
  const opp = DESTINATIONS.filter((d) => d.opportunity).sort((a, b) => a.weeklyFlights - b.weeklyFlights)
  const unserved = opp.filter((d) => d.weeklyFlights === 0)
  return answer(
    'connectivity',
    L(
      `The clearest opportunities are large markets with little or no direct service today: ${unserved.map((d) => d.city.en).join(', ')} have no direct flights in the synthetic network, and ${opp.filter((d) => d.weeklyFlights > 0).map((d) => d.city.en).join(', ')} are under-served for their demand. The Kingdom served ${PUBLISHED.results2025.intlDestinations} international destinations in 2025 against a 2030 target of ${PUBLISHED.targets2030.destinations}.`,
      `أوضح الفرص أسواق كبيرة بخدمة مباشرة قليلة أو معدومة اليوم: ${unserved.map((d) => d.city.ar).join('، ')} بلا رحلات مباشرة في الشبكة المصطنعة، و${opp.filter((d) => d.weeklyFlights > 0).map((d) => d.city.ar).join('، ')} دون الخدمة المناسبة لطلبها. خدمت المملكة ${PUBLISHED.results2025.intlDestinations} وجهة دولية في 2025 مقابل مستهدف ${PUBLISHED.targets2030.destinations} في 2030.`,
    ),
    [
      L('East Asia (Tokyo, Seoul) links tourism and investment flows; Central Asia (Tashkent, Almaty) adds Umrah and Hajj source demand.', 'شرق آسيا (طوكيو وسيول) يربط تدفقات السياحة والاستثمار؛ وآسيا الوسطى (طشقند وألماتي) تضيف طلب العمرة والحج.'),
      L('New routes raise both passenger and belly-cargo capacity, which supports the 4.5M tonne cargo ambition.', 'المسارات الجديدة ترفع طاقة الركاب وسعة الشحن في بطون الطائرات، مما يدعم طموح 4.5 مليون طن.'),
      L('Capacity at Riyadh and Jeddah must keep pace, or new routes displace existing ones.', 'يجب أن تواكب طاقة الرياض وجدة ذلك، وإلا ستزيح المسارات الجديدة مسارات قائمة.'),
    ],
    {
      chart: {
        kind: 'bar',
        title: L('Opportunity markets: weekly direct flights today', 'أسواق الفرص: الرحلات المباشرة الأسبوعية اليوم'),
        x: opp.map((d) => d.city),
        series: [{ key: 'w', label: L('Weekly flights', 'رحلات أسبوعية'), values: opp.map((d) => d.weeklyFlights), unit: '' }],
        horizontal: true,
      },
      actions: [{ kind: 'open_page', path: '/strategy', label: L('Open Vision 2030 intelligence', 'فتح ذكاء رؤية 2030') }],
      followUps: [q('Are we on track to achieve 330 million annual passengers by 2030?', 'هل نحن على المسار لتحقيق 330 مليون مسافر بحلول 2030؟'), q('How can we accelerate national air cargo growth?', 'كيف نسرّع نمو الشحن الجوي الوطني؟')],
      specialists: ['orchestrator', 'airports', 'forecast'],
      tools: ['connectivity_map'],
      evidence: ds('airports.flight_schedule', 'gaca.strategic_kpis', 'PUB-2025'),
      notes: [L('Route frequencies and opportunity flags are synthetic.', 'تكرارات المسارات وعلامات الفرص مصطنعة.')],
      memory: { intent: 'connectivity' },
    },
  )
}

function cargoImpact(): ExpertAnswer {
  const base = simulate()
  const night = simulate({ ...NO_LEVERS, cargoNightShift: true })
  const pk = base.days.reduce((a, b) => (b.peakGseUtil > a.peakGseUtil ? b : a))
  return answer(
    'cargo_impact',
    L(
      `Cargo and passengers share the same tugs, dollies and loaders at Jeddah. SAL's Hajj cargo (Zamzam, catering, pre-shipped pilgrim baggage) peaks at ${n0(pk.cargoT)} tonnes a day, pushing the shared pool to ${pct(pk.peakGseUtil)} at the busiest hour. Above about 92%, baggage delivery slows and the whole processing chain slows with it.`,
      `يتشارك الشحن والمسافرون القاطرات والعربات والرافعات نفسها في جدة. يبلغ شحن الحج لدى سال (زمزم والتموين وأمتعة الحجاج المشحونة مسبقاً) ذروة ${n0(pk.cargoT)} طن يومياً، فيدفع المعدات المشتركة إلى ${pct(pk.peakGseUtil)} في ساعة الذروة. وفوق نحو 92% يتباطأ تسليم الأمتعة وتتباطأ معه سلسلة المعالجة كلها.`,
    ),
    [
      L(`Moving non-urgent cargo to the 00:00–06:00 shift lowers the worst processing wait from ${base.maxWaitMin} to ${night.maxWaitMin} minutes on its own.`, `نقل الشحن غير العاجل إلى نوبة 00:00–06:00 يخفض أسوأ انتظار للمعالجة من ${base.maxWaitMin} إلى ${night.maxWaitMin} دقيقة بمفرده.`),
      L('Perishables, pharmaceuticals and Zamzam water stay on day shifts.', 'تبقى المواد سريعة التلف والأدوية وماء زمزم في النوبات النهارية.'),
      L(`SAL Jeddah handles ${n0(CARGO_HUBS.find((h) => h.airportId === 'JED')!.volume2026T)} t a year (2026, synthetic) at ${pct(CARGO_HUBS.find((h) => h.airportId === 'JED')!.warehouseUtil)} warehouse utilisation.`, `تتعامل سال جدة مع ${n0(CARGO_HUBS.find((h) => h.airportId === 'JED')!.volume2026T)} طن سنوياً (2026، مصطنع) بإشغال مستودعات ${pct(CARGO_HUBS.find((h) => h.airportId === 'JED')!.warehouseUtil)}.`),
    ],
    {
      chart: {
        kind: 'line',
        title: L('Jeddah: SAL cargo and shared ground-equipment peak', 'جدة: شحن سال وذروة المعدات الأرضية المشتركة'),
        x: base.days.map((d) => L(fmtDay(d.date), fmtDay(d.date, true))),
        series: [
          { key: 'gse', label: L('Shared equipment at peak hour (%)', 'المعدات المشتركة في ساعة الذروة (%)'), values: base.days.map((d) => Math.round(d.peakGseUtil * 100)), unit: '%' },
          { key: 't', label: L('Cargo (t/day)', 'الشحن (طن/يوم)'), values: base.days.map((d) => d.cargoT), unit: ' t', axis: 'right', kind: 'bar' },
        ],
        refs: [{ value: 92, label: L('Slowdown', 'التباطؤ') }],
      },
      citations: lookupKnowledge('cargo gse shared baggage night shift').slice(0, 1),
      actions: [{ kind: 'open_simulator', levers: { cargoNightShift: true }, label: L('Try the night shift in the simulator', 'جرّب النوبة الليلية في المحاكي') }],
      followUps: [q('Are we on track to achieve the national air cargo target?', 'هل نحن على المسار لتحقيق مستهدف الشحن الجوي؟'), q('What would happen if cargo demand increased by 25%?', 'ماذا لو زاد الطلب على الشحن 25%؟')],
      specialists: ['orchestrator', 'cargo'],
      tools: ['assess_cargo_and_ground_handling'],
      evidence: ds('sal.cargo_handling', 'sal.gse_pool', 'airports.passenger_processing', 'KB-CARGO-SHARED'),
      memory: { intent: 'cargo_impact', airportId: 'JED' },
    },
  )
}

function cargoGrowth(question = ''): ExpertAnswer {
  const c = cargoProjection()
  const target = PUBLISHED.targets2030.cargoMt
  const yrs = c.years.filter((y) => y.year >= 2022)
  const hubs = [...CARGO_HUBS].sort((a, b) => b.volume2026T / b.capacityT - a.volume2026T / a.capacityT)
  const hubFirst = /bottleneck|constraint|congest|where|اختناق|قيود|اين/.test(fold(question))
  const h0 = hubs[0]
  const hubLead = L(
    `The emerging bottleneck is ${city(h0.airportId).en}: ${pct(h0.volume2026T / h0.capacityT)} of handling capacity, warehouses at ${pct(h0.warehouseUtil)}, and its constraint is ${h0.bottleneck.en.charAt(0).toLowerCase() + h0.bottleneck.en.slice(1)}. Nationally, cargo reaches about ${(c.p50_2030 / 1e6).toFixed(2)}M tonnes in 2030 on the current trend, against the ${target}M tonne target.`,
    `الاختناق الناشئ في ${city(h0.airportId).ar}: ${pct(h0.volume2026T / h0.capacityT)} من طاقة المناولة، والمستودعات عند ${pct(h0.warehouseUtil)}، والقيد هو ${h0.bottleneck.ar}. وعلى المستوى الوطني يصل الشحن إلى نحو ${(c.p50_2030 / 1e6).toFixed(2)} مليون طن في 2030 على الاتجاه الحالي، مقابل مستهدف ${target} مليون طن.`,
  )
  return answer(
    'cargo_growth',
    hubFirst ? hubLead : L(
      `No: on the current ${(c.growth * 100).toFixed(1)}% trend, air cargo reaches about ${(c.p50_2030 / 1e6).toFixed(2)}M tonnes in 2030 against the ${target}M tonne target, which would need about ${(c.requiredCagr * 100).toFixed(0)}% growth a year. Closing that gap takes a step change: dedicated freighter connectivity, new hub capacity and faster clearance, not organic growth.`,
      `لا: على الاتجاه الحالي البالغ ${(c.growth * 100).toFixed(1)}% يصل الشحن الجوي إلى نحو ${(c.p50_2030 / 1e6).toFixed(2)} مليون طن في 2030 مقابل مستهدف ${target} مليون طن، الذي يتطلب نمواً سنوياً بنحو ${(c.requiredCagr * 100).toFixed(0)}%. وسد الفجوة يحتاج إلى قفزة نوعية: ربط بطائرات الشحن المخصصة وطاقة محاور جديدة وتخليص أسرع، لا النمو الطبيعي.`,
    ),
    [
      L(`2025: ${PUBLISHED.results2025.cargoMt}M tonnes (published).`, `2025: ${PUBLISHED.results2025.cargoMt} مليون طن (منشور).`),
      ...hubs.slice(0, 3).map((h) => L(`${city(h.airportId).en}: ${pct(h.volume2026T / h.capacityT)} of handling capacity, warehouses ${pct(h.warehouseUtil)}, import dwell ${h.importDwellH} h. Bottleneck: ${h.bottleneck.en}.`, `${city(h.airportId).ar}: ${pct(h.volume2026T / h.capacityT)} من طاقة المناولة، والمستودعات ${pct(h.warehouseUtil)}، وزمن بقاء الواردات ${h.importDwellH} ساعة. القيد: ${h.bottleneck.ar}.`)),
      L('E-commerce parcels are the fastest-growing segment (about 21% a year).', 'طرود التجارة الإلكترونية أسرع القطاعات نمواً (نحو 21% سنوياً).'),
    ],
    {
      chart: {
        kind: 'line',
        title: L('National air cargo (million tonnes)', 'الشحن الجوي الوطني (مليون طن)'),
        x: yrs.map((y) => L(String(y.year), String(y.year))),
        series: [
          { key: 'a', label: L('Actual', 'الفعلي'), values: yrs.map((y) => (y.actual ? +(y.actual / 1e6).toFixed(2) : null)), unit: 'Mt' },
          { key: 'f', label: L('Forecast', 'المتوقع'), values: yrs.map((y) => (y.p50 ? +(y.p50 / 1e6).toFixed(2) : y.year === 2026 ? +(y.actual! / 1e6).toFixed(2) : null)), unit: 'Mt' },
        ],
        refs: [{ value: target, label: L('Target', 'المستهدف') }],
      },
      actions: [{ kind: 'open_page', path: '/strategy', label: L('Open logistics intelligence', 'فتح الذكاء اللوجستي') }],
      followUps: [q('What would happen if cargo demand increased by 25%?', 'ماذا لو زاد الطلب على الشحن 25%؟'), q('Where are the emerging cargo bottlenecks?', 'أين تظهر اختناقات الشحن؟')],
      specialists: ['orchestrator', 'cargo', 'forecast'],
      tools: ['forecast_cargo', 'cargo_hub_status'],
      evidence: ds('sal.cargo_handling', 'airports.monthly_traffic', 'gaca.strategic_kpis', 'PUB-SAS'),
      memory: { intent: 'cargo_growth' },
    },
  )
}

function cargoScenarioAns(question: string, prev?: ExpertTurnMemory): ExpertAnswer {
  const p = parsePercent(question) ?? prev?.pct ?? 25
  const base = cargoScenario({ demandPct: 0, shiftsPct: 0, preclearancePct: 0, rerouteDmmPct: 0 })
  const up = cargoScenario({ demandPct: p, shiftsPct: 0, preclearancePct: 0, rerouteDmmPct: 0 })
  const fix = cargoScenario({ demandPct: p, shiftsPct: 10, preclearancePct: 20, rerouteDmmPct: 30 })
  const over = up.hubs.filter((h) => Math.round(h.util * 100) > 100)
  const listEn = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs[0])
  return answer(
    'cargo_scenario',
    L(
      `A ${p}% rise in cargo demand would push ${over.length ? listEn(over.map((h) => city(h.airportId).en)) : 'no hub'} past handling capacity; ${city(up.worst.airportId).en} would run at ${pct(up.worst.util)}. A package of extra shifts, digital pre-clearance and routing freighter growth through Dammam's spare capacity brings the worst hub back to ${pct(fix.worst.util)} for about SAR ${fix.costSarM}M a year.`,
      `ارتفاع الطلب على الشحن ${p}% سيدفع ${over.length ? over.map((h) => city(h.airportId).ar).join('، ') : 'لا محور'} إلى تجاوز طاقة المناولة؛ وسيعمل ${city(up.worst.airportId).ar} عند ${pct(up.worst.util)}. وحزمة من نوبات إضافية وتخليص مسبق رقمي وتوجيه نمو طائرات الشحن عبر طاقة الدمام الفائضة تعيد أسوأ محور إلى ${pct(fix.worst.util)} بنحو ${fix.costSarM} مليون ريال سنوياً.`,
    ),
    up.hubs.map((h) => L(`${city(h.airportId).en}: ${pct(base.hubs.find((b) => b.airportId === h.airportId)!.util)} → ${pct(h.util)} (with the package ${pct(fix.hubs.find((b) => b.airportId === h.airportId)!.util)})`, `${city(h.airportId).ar}: ${pct(base.hubs.find((b) => b.airportId === h.airportId)!.util)} ← ${pct(h.util)} (مع الحزمة ${pct(fix.hubs.find((b) => b.airportId === h.airportId)!.util)})`)),
    {
      chart: {
        kind: 'bar',
        title: L('Hub utilisation (% of handling capacity)', 'إشغال المحاور (% من طاقة المناولة)'),
        x: up.hubs.map((h) => city(h.airportId)),
        series: [
          { key: 'b', label: L('Today', 'اليوم'), values: base.hubs.map((h) => Math.round(h.util * 100)), unit: '%' },
          { key: 'u', label: L(`+${p}% demand`, `طلب +${p}%`), values: up.hubs.map((h) => Math.round(h.util * 100)), unit: '%' },
          { key: 'f', label: L('With package', 'مع الحزمة'), values: fix.hubs.map((h) => Math.round(h.util * 100)), unit: '%' },
        ],
        refs: [{ value: 100, label: L('Capacity', 'الطاقة') }],
      },
      actions: [{ kind: 'open_page', path: '/strategy', label: L('Open the cargo simulator', 'فتح محاكي الشحن') }],
      followUps: [q('Are we on track to achieve the national air cargo target?', 'هل نحن على المسار لتحقيق مستهدف الشحن؟')],
      specialists: ['orchestrator', 'cargo', 'simulation'],
      tools: ['simulate_cargo'],
      evidence: ds('sal.cargo_handling', 'sal.gse_pool'),
      memory: { intent: 'cargo_scenario', pct: p },
    },
  )
}

function passengerExperience(): ExpertAnswer {
  const rows = [...EXPERIENCE].sort((a, b) => terminalScore(b) - journeyIndex(b) - (terminalScore(a) - journeyIndex(a)))
  const med = EXPERIENCE.find((r) => r.airportId === 'MED')!
  const worstStage = STAGES.reduce((a, s) => (med.stages[s] < med.stages[a] ? s : a), STAGES[0])
  const top = [...COMPLAINT_CATEGORIES].sort((a, b) => b.change - a.change)[0]
  return answer(
    'passenger_experience',
    L(
      `The biggest opportunity is Madinah, and it is not inside the airport. Madinah scores ${terminalScore(med).toFixed(1)}/5 inside the terminal, among the best in the Kingdom, but only ${journeyIndex(med).toFixed(1)}/5 for the whole journey because of ${STAGE_LABEL[worstStage].en.toLowerCase()} (${med.stages[worstStage].toFixed(1)}/5): ${med.topIssue.en}.`,
      `أكبر فرصة في المدينة المنورة، وهي ليست داخل المطار. يسجل مطار المدينة ${terminalScore(med).toFixed(1)}/5 داخل الصالة، من الأفضل في المملكة، لكنه يسجل ${journeyIndex(med).toFixed(1)}/5 فقط للرحلة كاملة بسبب ${STAGE_LABEL[worstStage].ar} (${med.stages[worstStage].toFixed(1)}/5): ${med.topIssue.ar}.`,
    ),
    [
      ...rows.slice(1, 3).map((r) => L(`${city(r.airportId).en}: terminal ${terminalScore(r).toFixed(1)} vs journey ${journeyIndex(r).toFixed(1)}. ${r.topIssue.en}.`, `${city(r.airportId).ar}: الصالة ${terminalScore(r).toFixed(1)} مقابل الرحلة ${journeyIndex(r).toFixed(1)}. ${r.topIssue.ar}.`)),
      L(`Fastest-growing complaint category: ${top.label.en.toLowerCase()} (+${Math.round(top.change * 100)}% in 90 days).`, `أسرع فئات الشكاوى نمواً: ${top.label.ar} (+${Math.round(top.change * 100)}% خلال 90 يوماً).`),
      L('International visitors are the most affected group: they rely most on rail and buses after arrival.', 'الزوار الدوليون الفئة الأكثر تأثراً: فهم الأكثر اعتماداً على القطار والحافلات بعد الوصول.'),
    ],
    {
      chart: {
        kind: 'bar',
        title: L('Inside the terminal vs the whole journey (score out of 5)', 'داخل الصالة مقابل الرحلة كاملة (من 5)'),
        x: rows.map((r) => city(r.airportId)),
        series: [
          { key: 't', label: L('Inside the terminal', 'داخل الصالة'), values: rows.map((r) => +terminalScore(r).toFixed(2)), unit: '' },
          { key: 'j', label: L('Whole journey', 'الرحلة كاملة'), values: rows.map((r) => +journeyIndex(r).toFixed(2)), unit: '' },
        ],
      },
      insight: L('A terminal-only satisfaction score would rank Madinah near the top. Joining airport surveys with SAR and MoTLS data shows the journey breaks after the passenger leaves the terminal.', 'مؤشر الرضا داخل الصالة وحده يضع المدينة في القمة. وربط استبيانات المطار ببيانات سار ووزارة النقل يُظهر أن الرحلة تتعثر بعد مغادرة الصالة.'),
      actions: [{ kind: 'open_airport', airportId: 'MED', label: L('Open Madinah', 'فتح المدينة المنورة') }],
      followUps: [q('How does onward transport affect the passenger journey?', 'كيف يؤثر النقل اللاحق على رحلة المسافر؟'), q('Which operators should we prioritise for inspection?', 'أي المشغلين نعطيهم الأولوية في التفتيش؟')],
      specialists: ['orchestrator', 'airports', 'mobility'],
      tools: ['passenger_journey_scores'],
      evidence: ds('airports.passenger_feedback', 'sar.station_demand', 'motls.mobility_kpis'),
      notes: [L('Journey index = 0.6 × mean stage score + 0.4 × weakest stage.', 'مؤشر الرحلة = 0.6 × متوسط المراحل + 0.4 × أضعف مرحلة.')],
      memory: { intent: 'passenger_experience', airportId: 'MED' },
    },
  )
}

function readiness(): ExpertAnswer {
  const works = MAINTENANCE
  const jed = works.filter((w) => w.airportId === 'JED')
  const defer = jed.filter((w) => w.deferrable).reduce((s, w) => s + w.capacityLoss, 0)
  const with_ = simulate({ ...NO_LEVERS, deferMaintenance: true })
  const base = simulate()
  return answer(
    'readiness',
    L(
      `Matarat's quickest readiness gain is timing, not new assets: two planned works at Jeddah (${jed.map((w) => w.asset.en.toLowerCase()).join('; ')}) remove ${n0(jed.reduce((s, w) => s + w.capacityLoss, 0))} passengers a day of capacity right in the Hajj peak. Both are deferrable; moving them after the departures peak recovers ${n0(defer)} a day and cuts the worst wait from ${base.maxWaitMin} to ${with_.maxWaitMin} minutes on its own.`,
      `أسرع مكسب في الجاهزية لدى مطارات هو التوقيت لا الأصول الجديدة: عملان مخططان في جدة (${jed.map((w) => w.asset.ar).join('؛ ')}) يخفضان الطاقة بـ${n0(jed.reduce((s, w) => s + w.capacityLoss, 0))} مسافر يومياً في ذروة الحج تماماً. وكلاهما قابل للتأجيل؛ ونقلهما إلى ما بعد ذروة المغادرة يستعيد ${n0(defer)} يومياً ويخفض أسوأ انتظار من ${base.maxWaitMin} إلى ${with_.maxWaitMin} دقيقة بمفرده.`,
    ),
    [
      ...works.filter((w) => w.airportId !== 'JED').map((w) => L(`${city(w.airportId).en}: ${w.asset.en} (${fmtDay(w.fromDate)}–${fmtDay(w.toDate)}), ${w.deferrable ? 'deferrable' : 'safety-critical, keep'}.`, `${city(w.airportId).ar}: ${w.asset.ar} (${fmtDay(w.fromDate, true)}–${fmtDay(w.toDate, true)})، ${w.deferrable ? 'قابل للتأجيل' : 'حرج للسلامة، يُبقى'}.`)),
      L('Medium term: Jeddah Terminal 1 ramp-up and the new Taif airport add relief capacity for future Hajj seasons.', 'على المدى المتوسط: التشغيل الكامل للصالة 1 في جدة ومطار الطائف الجديد يضيفان طاقة تخفيف لمواسم الحج القادمة.'),
    ],
    {
      citations: lookupKnowledge('maintenance defer peak e-gate baggage matarat').slice(0, 1),
      actions: [{ kind: 'open_simulator', levers: { deferMaintenance: true }, label: L('Try deferral in the simulator', 'جرّب التأجيل في المحاكي') }],
      followUps: [q('Which airports will reach their capacity limits before 2030?', 'أي المطارات ستصل إلى حدود طاقتها قبل 2030؟'), q('What is the best combination of feasible interventions?', 'ما أفضل مزيج من التدخلات الممكنة؟')],
      specialists: ['orchestrator', 'readiness'],
      tools: ['assess_infrastructure_readiness'],
      evidence: ds('matarat.maintenance_plan', 'matarat.capital_projects', 'KB-MAINT-PEAK'),
      memory: { intent: 'readiness', airportId: 'JED' },
    },
  )
}

function regulatory(): ExpertAnswer {
  const r = rankedOperators()
  return answer(
    'regulatory',
    L(
      `For review, I would start with ${r[0].name.en} and ${r[1].name.en}: priority scores ${r[0].priority.score} and ${r[1].priority.score}/100, driven by passenger-rights compensation gaps and complaints resolved outside the service window. This is a prioritisation aid for GACA reviewers, not a regulatory finding.`,
      `للمراجعة، أبدأ بـ${r[0].name.ar} و${r[1].name.ar}: درجتا أولوية ${r[0].priority.score} و${r[1].priority.score}/100، مدفوعتان بفجوات تعويض حقوق المسافرين والشكاوى المحلولة خارج المهلة. هذه أداة لتحديد الأولويات لمراجعي الهيئة، وليست قراراً تنظيمياً.`,
    ),
    [
      ...r.slice(0, 3).map((o) => L(`${o.name.en}: compensation compliance ${pct(o.compensationCompliance)}, resolved in SLA ${pct(o.resolvedInSla)}, ${o.complaintsPer100k} complaints per 100k${o.anomalies[0] ? `; ${o.anomalies[0].en}` : ''}.`, `${o.name.ar}: الالتزام بالتعويض ${pct(o.compensationCompliance)}، والحل ضمن المهلة ${pct(o.resolvedInSla)}، و${o.complaintsPer100k} شكوى لكل 100 ألف${o.anomalies[0] ? `؛ ${o.anomalies[0].ar}` : ''}.`)),
      L('Operators are anonymised in this demonstration.', 'المشغلون مجهولو الهوية في هذا العرض.'),
    ],
    {
      chart: {
        kind: 'bar',
        title: L('Inspection priority (0–100)', 'أولوية التفتيش (0–100)'),
        x: r.map((o) => o.name),
        series: [{ key: 'p', label: L('Priority', 'الأولوية'), values: r.map((o) => o.priority.score), unit: '' }],
        horizontal: true,
      },
      citations: lookupKnowledge('compensation delay rights regulatory determinations').slice(0, 1),
      followUps: [q('Which airports have the greatest passenger experience improvement opportunities?', 'أي المطارات لديها أكبر فرص لتحسين تجربة المسافر؟')],
      specialists: ['orchestrator', 'airports', 'validation'],
      tools: ['operator_compliance'],
      evidence: ds('gaca.compliance', 'airports.passenger_feedback', 'KB-PAX-RIGHTS'),
      insight: L('AI-generated prioritisation; determinations are made only by authorised GACA staff.', 'أولويات مولدة بالذكاء الاصطناعي؛ ولا تصدر القرارات إلا من موظفي الهيئة المخولين.'),
      memory: { intent: 'regulatory' },
    },
  )
}

function resilience(): ExpertAnswer {
  const ruh = opsDay('RUH', SIM_TODAY)!
  const alt = AIRPORTS.filter((a) => ['DMM', 'ELQ', 'HOF'].includes(a.id)).map((a) => {
    const o = opsDay(a.id, SIM_TODAY)!
    return { a, headroom: Math.max(0, o.capacity - o.pax) }
  })
  const flights = Math.round(ruh.scheduledFlights * 0.12)
  const pax = Math.round(ruh.pax * 0.12)
  const head = alt.reduce((s, x) => s + x.headroom, 0)
  return answer(
    'resilience',
    L(
      `This morning's dust event at Riyadh is the live example: ${ruh.delayedDepartures} delayed departures and ${ruh.cancellations} cancellations. If a similar event closed Riyadh for six hours at peak, about ${n0(flights)} flights and ${n0(pax)} passengers would need diversion or retiming; Dammam, Qassim and Al-Ahsa together have about ${n0(head)} passengers of spare capacity today, so the network can absorb ${pct(Math.min(1, head / pax))} of it with onward buses pre-positioned.`,
      `موجة الغبار هذا الصباح في الرياض مثال حي: ${ruh.delayedDepartures} رحلة مغادرة متأخرة و${ruh.cancellations} إلغاء. ولو أغلق حدث مماثل الرياض ست ساعات في الذروة، فسيحتاج نحو ${n0(flights)} رحلة و${n0(pax)} مسافر إلى تحويل أو إعادة جدولة؛ ولدى الدمام والقصيم والأحساء معاً نحو ${n0(head)} مسافر من الطاقة الفائضة اليوم، فتستطيع الشبكة استيعاب ${pct(Math.min(1, head / pax))} منها مع تجهيز الحافلات مسبقاً.`,
    ),
    [
      ...alt.map((x) => L(`${x.a.city.en}: ${n0(x.headroom)} spare today`, `${x.a.city.ar}: ${n0(x.headroom)} فائض اليوم`)),
      L('The same playbook applies to Jeddah during Hajj, where diversion options are tighter because Madinah and Taif are near their limits.', 'ينطبق الدليل نفسه على جدة خلال الحج، حيث خيارات التحويل أضيق لأن المدينة والطائف قرب حدودهما.'),
    ],
    {
      citations: lookupKnowledge('weather dust diversion contingency resilience').slice(0, 1),
      followUps: [q('Which airports require my immediate attention?', 'أي المطارات تتطلب انتباهي الفوري؟')],
      specialists: ['orchestrator', 'airports', 'simulation'],
      tools: ['diversion_headroom'],
      evidence: ds('airports.ops_daily', 'motls.hajj_bus_plan', 'KB-RESILIENCE'),
      notes: [L('Diversion estimate assumes 12% of a day’s traffic in a six-hour peak window.', 'يفترض تقدير التحويل أن نافذة الذروة لست ساعات تمثل 12% من حركة اليوم.')],
      memory: { intent: 'resilience', airportId: 'RUH' },
    },
  )
}

function delaysToday(): ExpertAnswer {
  const ops = opsOn(SIM_TODAY)
  const r = [...ops].sort((a, b) => b.delayedDepartures - a.delayedDepartures).slice(0, 3)
  const top = r[0]
  const jed = opsDay('JED', SIM_TODAY)!
  const base = runScenario('none')
  const others = r.slice(1)
  return answer(
    'delays_today',
    L(
      `${city(top.airportId).en} has the most delayed departures today: ${top.delayedDepartures}, with ${pct(top.otp)} on time, after this morning's dust event. ${others.length ? `Next come ${others.map((o) => `${city(o.airportId).en} (${o.delayedDepartures})`).join(' and ')}.` : ''} Today's delays are not where the risk is: Jeddah, on time today at ${pct(jed.otp)}, is heading for a capacity breach in about ${base.firstBreachInHours} hours.`,
      `لدى ${city(top.airportId).ar} أكثر الرحلات المغادرة تأخيراً اليوم: ${top.delayedDepartures}، و${pct(top.otp)} في الموعد، بعد موجة الغبار صباح اليوم. ${others.length ? `ويليه ${others.map((o) => `${city(o.airportId).ar} (${o.delayedDepartures})`).join(' ثم ')}.` : ''} لكن تأخيرات اليوم ليست موضع الخطر: جدة الملتزمة بالمواعيد اليوم بنسبة ${pct(jed.otp)} تتجه إلى تجاوز طاقتها خلال نحو ${base.firstBreachInHours} ساعة.`,
    ),
    [],
    {
      metrics: [{ label: L(`${city(top.airportId).en} delays today`, `تأخيرات ${city(top.airportId).ar} اليوم`), value: String(top.delayedDepartures) }],
      followUps: [q('Why should we prioritise Jeddah over Riyadh?', 'لماذا يجب إعطاء الأولوية لمطار جدة مقارنة بمطار الرياض؟'), q('Which airports require my immediate attention?', 'أي المطارات تتطلب انتباهي الفوري؟')],
      specialists: ['orchestrator', 'airports'],
      tools: ['get_situation_context'],
      evidence: ds('airports.ops_daily'),
      memory: { intent: 'delays_today', airportId: top.airportId },
    },
  )
}

function whatIf(question: string): ExpertAnswer {
  const s = fold(question)
  const p = parsePercent(question)
  const busN = Number(s.match(/(\d[\d,]*)\s*(more |extra |additional )?(bus|buses|حافل)/)?.[1]?.replace(/,/g, '') ?? NaN)
  const base = runScenario('none')
  const opt = optimize()
  if (/demand|passengers|pilgrims|الطلب|المسافرين|الحجاج/.test(s) && p !== undefined) {
    const shocked = simulate({ ...NO_LEVERS, demandShockPct: p })
    const shockedOpt = simulate({ ...opt.levers, demandShockPct: p })
    const ok = shockedOpt.maxWaitMin <= WAIT_STANDARD_MIN && shockedOpt.maxOnwardWaitMin <= ONWARD_STANDARD_MIN
    return answer(
      'what_if',
      L(
        `If Hajj demand runs ${p}% above forecast, Jeddah's first breach comes after about ${shocked.firstBreachInHours ?? '—'} hours instead of ${base.firstBreachInHours}, and processing waits peak at ${shocked.maxWaitMin} minutes without action. The AI-optimised package then reaches ${shockedOpt.maxWaitMin} and ${shockedOpt.maxOnwardWaitMin} minutes: ${ok ? 'still within both 60-minute standards' : 'no longer within both 60-minute standards, so it would need strengthening'}.`,
        `إذا زاد طلب الحج ${p}% عن المتوقع، يأتي أول تجاوز في جدة بعد نحو ${shocked.firstBreachInHours ?? '—'} ساعة بدلاً من ${base.firstBreachInHours}، ويصل انتظار المعالجة إلى ${shocked.maxWaitMin} دقيقة دون تدخل. وتصل الحزمة المحسّنة عندها إلى ${shockedOpt.maxWaitMin} و${shockedOpt.maxOnwardWaitMin} دقيقة: ${ok ? 'ما زالت ضمن حدّي الستين دقيقة' : 'لم تعد ضمن حدّي الستين دقيقة، فتحتاج إلى تعزيز'}.`,
      ),
      [],
      { actions: [{ kind: 'open_simulator', scenarioId: 'optimized', levers: { demandShockPct: p }, label: L('Open the simulator', 'فتح المحاكي') }], specialists: ['orchestrator', 'airports', 'simulation'], tools: ['study_interventions'], evidence: ds('airports.passenger_processing', 'airports.flight_schedule'), memory: { intent: 'what_if', pct: p } },
    )
  }
  if (Number.isFinite(busN) || /bus|حافل/.test(s)) {
    const extra = Number.isFinite(busN) ? Math.min(busN, LEVERS.extraBuses.max) : 600
    const r = simulate({ ...NO_LEVERS, extraBuses: extra })
    return answer(
      'what_if',
      L(
        `Adding ${n0(extra)} Hajj bus departures a day on their own brings the longest onward wait from ${base.maxOnwardWaitMin} to ${r.maxOnwardWaitMin} minutes, but processing waits still peak at ${r.maxWaitMin} minutes, because the terminal is the main bottleneck. Buses work as part of the optimised package, which adds ${n0(opt.levers.extraBuses)} a day alongside staff, rail and slot changes.`,
        `إضافة ${n0(extra)} رحلة حافلات حج يومياً وحدها تخفض أطول انتظار للنقل من ${base.maxOnwardWaitMin} إلى ${r.maxOnwardWaitMin} دقيقة، لكن انتظار المعالجة يبقى عند ${r.maxWaitMin} دقيقة لأن الصالة هي عنق الزجاجة الرئيسي. وتنجح الحافلات ضمن الحزمة المحسّنة التي تضيف ${n0(opt.levers.extraBuses)} يومياً مع الموظفين والقطار وتعديل الفتحات.`,
      ),
      Number.isFinite(busN) && busN > LEVERS.extraBuses.max ? [L(`MoTLS can add at most about ${n0(LEVERS.extraBuses.max)} departures a day (licensed drivers).`, `يمكن لوزارة النقل إضافة نحو ${n0(LEVERS.extraBuses.max)} رحلة يومياً كحد أقصى (السائقون المرخصون).`)] : [],
      { actions: [{ kind: 'open_simulator', levers: { extraBuses: extra }, label: L('Open the simulator', 'فتح المحاكي') }], specialists: ['orchestrator', 'mobility', 'simulation'], tools: ['study_interventions'], evidence: ds('motls.hajj_bus_plan'), memory: { intent: 'what_if' } },
    )
  }
  return compareInterventions()
}

function dataSource(): ExpertAnswer {
  return answer(
    'data_source',
    L(
      `All operational figures in this demonstration are synthetic: generated, deterministic data shaped like what the airport operators, Matarat, SAR, SAL and the Ministry of Transport hold. Only the national targets (330M passengers, 250 destinations, 4.5M tonnes of cargo), the 2025 results and the Hajj 1446 figures are published by GACA, and they are marked Published on screen.`,
      `جميع الأرقام التشغيلية في هذا العرض مصطنعة: بيانات مولدة وثابتة على غرار ما تملكه مشغلو المطارات ومطارات وسار وسال ووزارة النقل. والأرقام المنشورة من الهيئة هي فقط المستهدفات الوطنية (330 مليون مسافر و250 وجهة و4.5 مليون طن شحن) ونتائج 2025 وأرقام حج 1446، وتظهر بعلامة منشور على الشاشة.`,
    ),
    [L(`Connected to the enterprise, the same tools would read ${DATASETS.length} governed tables in the Cloudera lakehouse instead.`, `وعند الربط بالمؤسسة تقرأ الأدوات نفسها ${DATASETS.length} جدولاً محكوماً في مستودع Cloudera.`)],
    { actions: [{ kind: 'open_architecture', label: L('Open the architecture', 'فتح البنية التقنية') }], memory: { intent: 'data_source' } },
  )
}

function airportStatus(id: string): ExpertAnswer {
  const a = ap(id)
  const r = riskOf(id)
  const today = opsDay(id, SIM_TODAY)!
  const lead = [...r.contributions].sort((x, y) => y.points - x.points)[0]
  return answer(
    'airport_status',
    L(
      `${a.city.en} (${a.id}) today: ${n0(today.scheduledFlights)} flights, about ${n0(today.pax)} passengers at ${pct(r.todayUtil)} of declared capacity, ${pct(today.otp)} of departures on time. Over the next seven days it peaks at ${pct(r.peakUtil)} on ${fmtDay(r.peakDate)}; its emerging-risk score is ${r.score}/100${r.score >= 20 ? `, led by ${lead.detail.en[0].toLowerCase() + lead.detail.en.slice(1)}` : ''}.`,
      `${a.city.ar} (${a.id}) اليوم: ${n0(today.scheduledFlights)} رحلة، ونحو ${n0(today.pax)} مسافر عند ${pct(r.todayUtil)} من الطاقة المعلنة، و${pct(today.otp)} من المغادرة في موعدها. وخلال الأيام السبعة القادمة تبلغ الذروة ${pct(r.peakUtil)} في ${fmtDay(r.peakDate, true)}؛ ومؤشر الخطر الناشئ ${r.score}/100${r.score >= 20 ? `، ويتصدره: ${lead.detail.ar}` : ''}.`,
    ),
    [
      L(`Operator: ${a.operator.en}. Experience index ${today.pxi}; ${today.complaints} complaints today.`, `المشغل: ${a.operator.ar}. مؤشر التجربة ${today.pxi}؛ و${today.complaints} شكوى اليوم.`),
      L(`2025 passengers ${a.pax2025M}M (synthetic) against ${a.capacityM}M design capacity.`, `مسافرو 2025: ${a.pax2025M} مليون (مصطنع) مقابل طاقة تصميمية ${a.capacityM} مليون.`),
    ],
    {
      actions: [{ kind: 'open_airport', airportId: id, label: L(`Open ${a.city.en}`, `فتح ${a.city.ar}`) }],
      followUps: id === 'JED' ? [q('What will happen if we do not intervene?', 'ماذا سيحدث إذا لم نتدخل؟')] : [q('Which airports require my immediate attention?', 'أي المطارات تتطلب انتباهي الفوري؟')],
      specialists: ['orchestrator', 'airports'],
      tools: ['get_airport'],
      evidence: ds('airports.ops_daily', 'airports.flight_schedule'),
      memory: { intent: 'airport_status', airportId: id },
      scopePatch: { airportId: id },
    },
  )
}

function forecastAns(): ExpertAnswer {
  const base = simulate()
  const u = uncertainty()
  return answer(
    'forecast',
    L(
      `Jeddah demand rises from ${n0(base.days[0].demand)} passengers today to a peak of ${n0(base.days[base.peakDay].demand)} on ${fmtDay(base.days[base.peakDay].date)} (80% range ${n0(u.band[base.peakDay].lo)}–${n0(u.band[base.peakDay].hi)}), then eases as the arrival phase ends before Arafah.`,
      `يرتفع الطلب في جدة من ${n0(base.days[0].demand)} مسافر اليوم إلى ذروة ${n0(base.days[base.peakDay].demand)} في ${fmtDay(base.days[base.peakDay].date, true)} (النطاق 80%: ${n0(u.band[base.peakDay].lo)}–${n0(u.band[base.peakDay].hi)})، ثم يتراجع مع انتهاء مرحلة الوصول قبل يوم عرفة.`,
    ),
    [
      L('The forecast is built from filed schedules and seat counts multiplied by forecast load factors, with an uncertainty band that widens by about 1.2 points a day.', 'يُبنى التوقع من الجداول المقدمة وعدد المقاعد مضروباً في معاملات الإشغال المتوقعة، مع نطاق عدم يقين يتسع بنحو 1.2 نقطة يومياً.'),
      L(`Arrivals make up ${pct(base.days[base.peakDay].arrivals / base.days[base.peakDay].demand)} of the peak day, which is why onward rail and buses matter.`, `يشكل القادمون ${pct(base.days[base.peakDay].arrivals / base.days[base.peakDay].demand)} من يوم الذروة، ولهذا يهم النقل بالقطار والحافلات.`),
    ],
    {
      chart: demandChart(base),
      followUps: [q('How accurate is the demand forecast?', 'ما مدى دقة توقعات الطلب؟'), q('What will happen if we do not intervene?', 'ماذا سيحدث إذا لم نتدخل؟')],
      actions: [{ kind: 'open_page', path: '/predict', label: L('Open the Predictive Intelligence Center', 'فتح مركز الذكاء التنبؤي') }],
      specialists: ['orchestrator', 'forecast'],
      tools: ['forecast_airport_demand'],
      evidence: ds('airports.flight_schedule', 'airports.monthly_traffic'),
      memory: { intent: 'forecast', airportId: 'JED' },
    },
  )
}

function explainModel(): ExpertAnswer {
  const b = backtest()
  const p = nationalProjection()
  return answer(
    'explain_model',
    L(
      `Two models sit behind the predictions. The long-range demand model is a log-linear regression with month, Hajj and Ramadan effects; trained to the end of 2025, it forecast January 2026 to April 2027 with a mean absolute error of ${(b.mape * 100).toFixed(1)}%. The short-range Jeddah model is a schedule-based queue simulation whose uncertainty band (P10–P90) moves the first breach between ${uncertainty().breachEarliest} and ${uncertainty().breachLatest} hours.`,
      `يقف نموذجان خلف التوقعات. نموذج الطلب طويل المدى انحدار لوغاريتمي خطي مع آثار الشهر والحج ورمضان؛ دُرّب حتى نهاية 2025 وتوقع الفترة من يناير 2026 إلى أبريل 2027 بمتوسط خطأ مطلق ${(b.mape * 100).toFixed(1)}%. ونموذج جدة قصير المدى محاكاة طوابير مبنية على الجداول، ونطاق عدم اليقين فيه (P10–P90) يحرك أول تجاوز بين ${uncertainty().breachEarliest} و${uncertainty().breachLatest} ساعة.`,
    ),
    [
      L(`Fitted trend: ${(p.fit.annualGrowth * 100).toFixed(1)}% a year; residual standard deviation ${(p.fit.residualSd * 100).toFixed(1)}% a month.`, `الاتجاه المقدر: ${(p.fit.annualGrowth * 100).toFixed(1)}% سنوياً؛ والانحراف المعياري للبواقي ${(p.fit.residualSd * 100).toFixed(1)}% شهرياً.`),
      L('Simple, explainable models were chosen deliberately: the drivers (season, pilgrimage, schedules) are known, and every prediction can be traced back to them.', 'اختيرت نماذج بسيطة وقابلة للتفسير عمداً: المحركات (الموسم والحج والجداول) معروفة، ويمكن تتبع كل توقع إليها.'),
      L('Limitations: trained on synthetic data; structural breaks (new airports, policy changes) are not learned from history and enter as explicit scenarios.', 'القيود: دُرّب على بيانات مصطنعة؛ ولا تُتعلم التحولات الهيكلية (مطارات جديدة وتغير السياسات) من التاريخ بل تدخل كسيناريوهات صريحة.'),
    ],
    {
      metrics: [{ label: L('Backtest MAPE', 'خطأ الاختبار الرجعي'), value: `${(b.mape * 100).toFixed(1)}%` }, { label: L('Months tested', 'الأشهر المختبرة'), value: String(b.months) }],
      actions: [{ kind: 'open_page', path: '/predict', label: L('Open the Predictive Intelligence Center', 'فتح مركز الذكاء التنبؤي') }],
      specialists: ['orchestrator', 'forecast'],
      tools: ['model_card'],
      evidence: ds('airports.monthly_traffic'),
      memory: { intent: 'explain_model' },
    },
  )
}

function architecture(): ExpertAnswer {
  return answer(
    'architecture',
    L(
      'Everything I answer comes from one governed copy of the data: GACA’s existing Cloudera lakehouse already consolidates SAR, SAL, the airports, Matarat and MoTLS. On top of that foundation, the proposed next chapter adds streaming ingestion, machine-learning models, a governed language model and agents that call tools on the data, with lineage and access policies applied throughout.',
      'كل ما أجيب به يأتي من نسخة واحدة محكومة من البيانات: مستودع كلاوديرا القائم لدى الهيئة يجمع بالفعل بيانات سار وسال والمطارات ومطارات ووزارة النقل. وعلى هذا الأساس يضيف الفصل التالي المقترح الاستيعاب المتدفق ونماذج التعلم الآلي ونموذجاً لغوياً محكوماً ووكلاء يستدعون الأدوات على البيانات، مع تطبيق تتبع المصدر وسياسات الوصول في كل مرحلة.',
    ),
    [
      L('Existing: the enterprise data lakehouse and the integrations with the five providers.', 'القائم: مستودع البيانات المؤسسي والتكامل مع الجهات الخمس.'),
      L('Proposed: streaming (NiFi, Kafka), Cloudera AI for models and inference, agent orchestration, and an executive experience like this one.', 'المقترح: التدفق (NiFi وKafka) وكلاوديرا AI للنماذج والاستدلال وتنسيق الوكلاء وتجربة تنفيذية كهذه.'),
      L('This demonstration runs on synthetic data and connects to no production system.', 'يعمل هذا العرض على بيانات مصطنعة ولا يتصل بأي نظام إنتاجي.'),
    ],
    {
      actions: [{ kind: 'open_architecture', trace: true, label: L('Trace this question through the architecture', 'تتبع هذا السؤال عبر البنية') }],
      memory: { intent: 'architecture' },
    },
  )
}

function knowledge(question: string): ExpertAnswer {
  const hits = lookupKnowledge(question)
  if (!hits.length) return unknown()
  const h = hits[0]
  return answer(
    'knowledge',
    L(`According to "${h.title.en}"${h.kind === 'synthetic' ? ' (synthetic reference document)' : ''}: ${h.text.en}`, `وفقاً لـ«${h.title.ar}»${h.kind === 'synthetic' ? ' (وثيقة مرجعية مصطنعة)' : ''}: ${h.text.ar}`),
    hits.slice(1).map((x) => L(`Also relevant, "${x.title.en}": ${x.text.en}`, `ذو صلة أيضاً، «${x.title.ar}»: ${x.text.ar}`)),
    { citations: hits, tools: ['search_knowledge_base'], evidence: hits.map((x) => x.ref), memory: { intent: 'knowledge' } },
  )
}

function unknown(): ExpertAnswer {
  return answer(
    'unknown',
    L('I could not place that question in the data I hold. I can answer about airport operations and risk, Hajj readiness, rail and ground transport, cargo, passenger experience, Vision 2030 targets and capacity, and how the platform works.', 'لم أتمكن من ربط السؤال بالبيانات المتاحة لدي. يمكنني الإجابة عن عمليات المطارات ومخاطرها، والاستعداد للحج، والقطار والنقل البري، والشحن، وتجربة المسافر، ومستهدفات رؤية 2030 والطاقة، وكيف تعمل المنصة.'),
    [],
    {
      actions: [ask('Which airports require my immediate attention?', 'أي المطارات تتطلب انتباهي الفوري؟'), ask('Are we on track for Vision 2030?', 'هل نحن على المسار لرؤية 2030؟')],
      memory: { intent: 'unknown' },
    },
  )
}

function limit(): ExpertAnswer {
  return answer(
    'limit',
    L('That is outside what this platform holds: it has no ticketing, fares, visas or personal data. I can help with national operations, forecasts, readiness and strategy.', 'هذا خارج ما تحتويه المنصة: لا تحتوي على التذاكر أو الأسعار أو التأشيرات أو البيانات الشخصية. يمكنني المساعدة في العمليات الوطنية والتوقعات والجاهزية والاستراتيجية.'),
    [],
    { actions: [ask("Give me today's national aviation executive briefing", 'أعطني ملخصاً تنفيذياً عن أداء قطاع الطيران')], memory: { intent: 'limit' } },
  )
}

/* ------------------------------------------------------------------ */
/* Dispatcher                                                          */
/* ------------------------------------------------------------------ */

function family(intent: Intent, req: ExpertRequest): ExpertAnswer {
  const { question, context: ctx, previous } = req
  switch (intent) {
    case 'briefing_today':
      return briefingToday(ctx)
    case 'attention':
      return attention(ctx)
    case 'why_jeddah':
      return whyJeddah()
    case 'hajj_risks':
      return hajjRisks(ctx)
    case 'rail_relation':
      return railRelation()
    case 'no_intervention':
      return noIntervention(ctx)
    case 'readiness':
      return readiness()
    case 'cargo_impact':
      return cargoImpact()
    case 'rail_scenario':
      return railScenario(question, previous)
    case 'compare_interventions':
      return compareInterventions()
    case 'best_combo':
      return bestCombo()
    case 'action_plan':
    case 'board_report':
      return actionPlan(req.latestRun, intent)
    case 'vision_track':
      return visionTrack()
    case 'capacity_limits':
      return capacityLimits()
    case 'invest_priority':
      return investPriority()
    case 'accelerate_project':
      return accelerateProject(question)
    case 'connectivity':
      return connectivity()
    case 'cargo_growth':
      return cargoGrowth(question)
    case 'cargo_scenario':
      return cargoScenarioAns(question, previous)
    case 'passenger_experience':
      return passengerExperience()
    case 'resilience':
      return resilience()
    case 'regulatory':
      return regulatory()
    case 'delays_today':
      return delaysToday()
    case 'what_if':
      return whatIf(question)
    case 'data_source':
      return dataSource()
    case 'airport_status':
      return airportStatus(parseAirports(question)[0] ?? previous?.airportId ?? ctx.airportId ?? 'JED')
    case 'forecast':
      return forecastAns()
    case 'explain_model':
      return explainModel()
    case 'architecture':
      return architecture()
    case 'knowledge':
      return knowledge(question)
    case 'limit':
      return limit()
    case 'why': {
      if (!previous) return unknown()
      const again = family(previous.intent === 'why' ? 'attention' : previous.intent, { ...req, question: '' })
      return { ...again, intent: 'why', conclusion: again.points[0] ?? again.conclusion, points: again.points.slice(1) }
    }
    default:
      return unknown()
  }
}

/** Answer locally; multi-part questions are split and answered part by part. */
export function answerLocally(req: ExpertRequest): ExpertAnswer {
  const parts = splitParts(req.question)
  if (parts.length > 1) {
    const kinds = parts.slice(0, 3).map((p) => classify(p, req.previous))
    if (new Set(kinds).size > 1 && kinds.every((k) => k !== 'unknown')) {
      const answers = parts.slice(0, 3).map((p, i) => family(kinds[i], { ...req, question: p }))
      const first = answers[0]
      return {
        ...first,
        intent: 'multi',
        conclusion: L(`You asked ${answers.length} things; here they are in turn.`, `سألت عن ${answers.length} أمور؛ إليك الإجابة عن كل منها.`),
        parts: answers,
        points: [],
        chart: answers.find((a) => a.chart)?.chart,
        memory: answers[answers.length - 1].memory,
        followUps: answers[answers.length - 1].followUps,
      }
    }
  }
  const intent = classify(req.question, req.previous)
  const a = family(intent, req)
  const expert = (req.expertId ?? 'faisal') as ExpertId
  const leads = LEADS[expert] ?? LEADS.faisal
  const lead = leads[(req.turn ?? 0) % leads.length]
  return { ...a, lead: a.intent === 'unknown' || a.intent === 'limit' ? undefined : lead }
}

export class LocalExpertProvider implements ExpertProvider {
  readonly id = 'local'
  async answer(req: ExpertRequest): Promise<ExpertAnswer> {
    return answerLocally(req)
  }
}

/* ------------------------------------------------------------------ */
/* Today's report assistant                                            */
/* ------------------------------------------------------------------ */

export type ReportIntent = 'report_rank' | 'report_airport' | 'report_compare' | 'report_total' | 'report_limit'

export function classifyReport(question: string): ReportIntent {
  const s = fold(question)
  if (/forecast|predict|tomorrow|this week|next week|coming|risk|why|cause|hajj|capacity|rail|train|bus|cargo|2030|توقع|غدا|القادم|هذا الاسبوع|خطر|لماذا|سبب|الحج|الطاقه|الطاقة|طاقت|ستتجاوز|القطار|الحافلات|الشحن/.test(s)) return 'report_limit'
  const airports = parseAirports(question)
  if (airports.length > 1) return 'report_compare'
  const ranks = /most|highest|lowest|worst|best|least|fewest|rank|top|busiest|which airport|which airports|attention|اكثر|اعلي|اقل|ادني|اسوا|افضل|ترتيب|اي مطار|اي المطارات|انتباه|ازحم/.test(s)
  if (airports.length === 1 && !/which airport|اي مطار|اي المطارات/.test(s)) return 'report_airport'
  if (ranks) return 'report_rank'
  if (/total|how many|national|overall|kingdom|كم|اجمالي|المملكه|عدد/.test(s)) return 'report_total'
  return 'report_limit'
}

type ReportMetric = 'delayed' | 'otp' | 'cancellations' | 'pax' | 'flights'
function reportMetric(question: string): ReportMetric {
  const s = fold(question)
  if (/on.?time|otp|punctual|الالتزام|بالمواعيد|في الموعد|الانضباط/.test(s)) return 'otp'
  if (/cancel|الغاء|الغاءات|ملغا/.test(s)) return 'cancellations'
  if (/passenger|pax|busiest|traffic|مسافر|المسافرين|ازحم|حركه/.test(s)) return 'pax'
  if (/flights|movements|رحلات|الرحلات/.test(s) && !/delay|late|تاخير|متاخر/.test(s)) return 'flights'
  return 'delayed'
}

/** Today's report answers only what its table holds: flights, delays, cancellations, on-time and passengers today. */
export function answerReport(req: ExpertRequest): ExpertAnswer {
  const intent = classifyReport(req.question)
  const day = HAJJ_DATES[Math.min(HAJJ_DATES.length - 1, Math.max(0, Math.floor((req.context.clockMs - Date.parse('2027-05-01T21:00:00Z')) / 86_400_000)))]
  const ops = opsOn(day)
  const base = (conclusion: Bilingual, points: Bilingual[] = []): ExpertAnswer => ({ intent: 'unknown', conclusion, points, metrics: [], actions: [], basis: L("Today's report", 'التقرير الحالي'), memory: { intent: 'unknown' }, source: 'local', layer: 'report' })
  const cancels = (v: number) => L(`${v} ${v === 1 ? 'cancellation' : 'cancellations'}`, `${v} ${v === 1 ? 'إلغاء' : 'إلغاءات'}`)
  const line = (o: (typeof ops)[number]): Bilingual => {
    const c = cancels(o.cancellations)
    return L(
      `${city(o.airportId).en}: ${n0(o.scheduledFlights)} flights, ${o.delayedDepartures} delayed departures, ${c.en}, ${pct(o.otp)} on time, about ${n0(o.pax)} passengers`,
      `${city(o.airportId).ar}: ${n0(o.scheduledFlights)} رحلة، و${o.delayedDepartures} مغادرة متأخرة، و${c.ar}، و${pct(o.otp)} في الموعد، ونحو ${n0(o.pax)} مسافر`,
    )
  }
  if (intent === 'report_rank') {
    const metric = reportMetric(req.question)
    const s = fold(req.question)
    const asc = metric === 'otp' ? !/best|highest|افضل|اعلي/.test(s) : /lowest|least|fewest|اقل|ادني/.test(s)
    const val = (o: (typeof ops)[number]) => (metric === 'delayed' ? o.delayedDepartures : metric === 'otp' ? o.otp : metric === 'cancellations' ? o.cancellations : metric === 'pax' ? o.pax : o.scheduledFlights)
    const pool = metric === 'otp' ? ops.filter((o) => o.scheduledFlights >= 50) : ops
    const r = [...pool].sort((a, b) => (asc ? val(a) - val(b) : val(b) - val(a)) || b.scheduledFlights - a.scheduledFlights).slice(0, 3)
    const fig = (o: (typeof ops)[number]): Bilingual =>
      metric === 'delayed' ? L(`${o.delayedDepartures} delayed departures, ${pct(o.otp)} on time`, `${o.delayedDepartures} مغادرة متأخرة، و${pct(o.otp)} في الموعد`)
      : metric === 'otp' ? L(`${pct(o.otp)} on time, ${o.delayedDepartures} delayed departures`, `${pct(o.otp)} في الموعد، و${o.delayedDepartures} مغادرة متأخرة`)
      : metric === 'cancellations' ? cancels(o.cancellations)
      : metric === 'pax' ? L(`about ${n0(o.pax)} passengers`, `نحو ${n0(o.pax)} مسافر`)
      : L(`${n0(o.scheduledFlights)} flights`, `${n0(o.scheduledFlights)} رحلة`)
    const what: Record<ReportMetric, Bilingual> = {
      delayed: asc ? L('the fewest delayed departures', 'أقل عدد من الرحلات المتأخرة') : L('the most delayed departures', 'أكثر الرحلات المغادرة تأخيراً'),
      otp: asc ? L('the lowest on-time performance (airports with 50+ flights)', 'أدنى التزام بالمواعيد (المطارات التي لديها 50 رحلة أو أكثر)') : L('the highest on-time performance (airports with 50+ flights)', 'أعلى التزام بالمواعيد (المطارات التي لديها 50 رحلة أو أكثر)'),
      cancellations: asc ? L('the fewest cancellations', 'أقل الإلغاءات') : L('the most cancellations', 'أكثر الإلغاءات'),
      pax: asc ? L('the fewest passengers', 'أقل عدد من المسافرين') : L('the most passengers', 'أكثر عدد من المسافرين'),
      flights: asc ? L('the fewest flights', 'أقل عدد من الرحلات') : L('the most flights', 'أكثر عدد من الرحلات'),
    }
    const top = fig(r[0])
    return base(
      L(`${city(r[0].airportId).en} has ${what[metric].en} today: ${top.en}.`, `يسجل ${city(r[0].airportId).ar} ${what[metric].ar} اليوم: ${top.ar}.`),
      r.slice(1).map((o) => L(`${city(o.airportId).en}: ${fig(o).en}`, `${city(o.airportId).ar}: ${fig(o).ar}`)),
    )
  }
  if (intent === 'report_compare') {
    const ids = parseAirports(req.question).slice(0, 3)
    const rows = ids.map((id) => ops.find((x) => x.airportId === id)).filter((o): o is (typeof ops)[number] => !!o)
    const worst = [...rows].sort((a, b) => b.delayedDepartures - a.delayedDepartures)[0]
    return base(
      L(`Of these, ${city(worst.airportId).en} has more delayed departures today (${worst.delayedDepartures}).`, `من بينها يسجل ${city(worst.airportId).ar} أكثر الرحلات المتأخرة اليوم (${worst.delayedDepartures}).`),
      rows.map(line),
    )
  }
  if (intent === 'report_airport') {
    const id = parseAirports(req.question)[0]
    const o = ops.find((x) => x.airportId === id)
    if (!o) return base(L(`${city(id).en} is not in today's report.`, `${city(id).ar} ليس في تقرير اليوم.`))
    const l = line(o)
    return base(L(`${l.en.replace(':', ' today:')}.`, `${l.ar.replace(':', ' اليوم:')}.`))
  }
  if (intent === 'report_total') {
    const f = ops.reduce((s, o) => s + o.scheduledFlights, 0)
    const d = ops.reduce((s, o) => s + o.delayedDepartures, 0)
    const c = ops.reduce((s, o) => s + o.cancellations, 0)
    const p = ops.reduce((s, o) => s + o.pax, 0)
    return base(L(`Across the Kingdom today: ${n0(f)} flights, ${n0(d)} delayed departures, ${n0(c)} cancellations and about ${n0(p)} passengers.`, `على مستوى المملكة اليوم: ${n0(f)} رحلة، و${n0(d)} مغادرة متأخرة، و${n0(c)} إلغاء، ونحو ${n0(p)} مسافر.`))
  }
  return base(L("This report only counts today's flights, delays, cancellations and passengers. It holds no forecasts, capacity, rail, cargo or causes. The digital experts can answer that.", 'يحصي هذا التقرير رحلات اليوم وتأخيراتها وإلغاءاتها ومسافريها فقط. ولا يحتوي على توقعات أو طاقة أو قطارات أو شحن أو أسباب. يمكن للخبراء الرقميين الإجابة عن ذلك.'))
}

export { expertById }
export const REPORT_DAY0 = addDays(SIM_TODAY, 0)
export const NOW_H = NOW_HOUR
export const ONWARD_STD = ONWARD_STANDARD_MIN
