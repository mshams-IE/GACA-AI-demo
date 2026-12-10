import { kbRef, retrieve } from '../data/aviation/knowledge'
import { airportById, DATA_VERSION, MAINTENANCE, orgById, PROJECTS } from '../data/aviation/master'
import {
  ASSUMPTIONS,
  CARGO_CAPACITY_T,
  HAJJ_DATES,
  LEVERS,
  NOW_HOUR,
  ONWARD_STANDARD_MIN,
  optimize,
  runScenario,
  SCENARIO_LABEL,
  scenarioLevers,
  simulate,
  uncertainty,
  WAIT_STANDARD_MIN,
  type HajjLevers,
  type LeverKey,
  type ScenarioId,
  type SimResult,
} from '../domain/models/hajjModel'
import { conventionalRanking, FACTORS, riskOf, riskRanking, type AirportRisk } from '../domain/models/risk'
import type { Bilingual, KeyValue, OrgId, RunScope } from '../domain/types'

/**
 * The specialist agents' tools. Each reads the synthetic lakehouse tables through the domain models and returns
 * typed data, the findings it shows in the agent view, and the datasets or documents it read (evidence).
 * Nothing here writes to an operational system.
 */

const L = (en: string, ar: string): Bilingual => ({ en, ar })
export const n0 = (v: number) => Math.round(v).toLocaleString('en-US')
export const pct = (v: number) => `${Math.round(v * 100)}%`
const day = (iso: string, ar = false) => {
  const d = new Date(`${iso}T00:00:00Z`)
  return d.toLocaleDateString(ar ? 'ar-SA-u-nu-latn-ca-gregory' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
}
const hourLabel = (h: number, ar = false) => {
  const d = Math.floor(h / 24)
  const hh = String(h % 24).padStart(2, '0')
  return `${day(HAJJ_DATES[d], ar)} ${hh}:00`
}
export { day as fmtDay, hourLabel }

export interface ToolResult<T> {
  data: T
  inputs: KeyValue[]
  findings: KeyValue[]
  evidenceRefs: string[]
}

/* ---------------- orchestrator ---------------- */

export interface SituationContext {
  airportId: string
  conventionalTop: string
  predictiveTop: string
  horizonDays: number
  question: string
}

export function getSituationContext(scope: RunScope, question = ''): ToolResult<SituationContext> {
  const conv = conventionalRanking()[0]
  const pred = riskRanking()[0]
  return {
    data: { airportId: scope.airportId, conventionalTop: conv.airportId, predictiveTop: pred.airportId, horizonDays: 7, question },
    inputs: [
      { label: L('Scope', 'النطاق'), value: scope.airportId },
      { label: L('Data version', 'إصدار البيانات'), value: scope.snapshotVersion },
    ],
    findings: [
      { label: L("Most delays today", 'الأكثر تأخيراً اليوم'), value: conv.airportId },
      { label: L('Highest emerging risk (7 days)', 'أعلى خطر ناشئ (7 أيام)'), value: pred.airportId, tone: 'critical' },
    ],
    evidenceRefs: ['airports.ops_daily', 'gaca.strategic_kpis'],
  }
}

/* ---------------- airport operations ---------------- */

export interface AirportPressure {
  airportId: string
  days: { date: string; demand: number; capacity: number; utilisation: number }[]
  peakDate: string
  peakUtilisation: number
  peakGap: number
  firstBreachInHours?: number
  firstBreachLabel?: Bilingual
  maxWaitMin: number
  todayOtp: number
}

export function assessAirportPressure(scope: RunScope): ToolResult<AirportPressure> {
  const base = simulate()
  const r = riskOf('JED')
  const peak = base.days[base.peakDay]
  const breachH = base.firstBreachHour
  const data: AirportPressure = {
    airportId: 'JED',
    days: base.days.map((d) => ({ date: d.date, demand: d.demand, capacity: d.capacity, utilisation: d.utilisation })),
    peakDate: peak.date,
    peakUtilisation: base.peakUtilisation,
    peakGap: base.peakGap,
    firstBreachInHours: base.firstBreachInHours,
    firstBreachLabel: breachH !== undefined ? L(hourLabel(breachH), hourLabel(breachH, true)) : undefined,
    maxWaitMin: base.maxWaitMin,
    todayOtp: r.todayOtp,
  }
  return {
    data,
    inputs: [
      { label: L('Airport', 'المطار'), value: 'JED' },
      { label: L('Horizon', 'الأفق'), value: L(`${HAJJ_DATES.length} days, hourly`, `${HAJJ_DATES.length} أيام، كل ساعة`) },
      { label: L('Scope', 'النطاق'), value: scope.airportId },
    ],
    findings: [
      { label: L('Peak demand', 'ذروة الطلب'), value: L(`${n0(peak.demand)} on ${day(peak.date)}`, `${n0(peak.demand)} في ${day(peak.date, true)}`) },
      { label: L('Declared capacity at peak', 'الطاقة المعلنة في الذروة'), value: n0(peak.capacity) },
      { label: L('Peak utilisation', 'ذروة الإشغال'), value: pct(base.peakUtilisation), tone: 'critical' },
      { label: L('First wait above 60 min', 'أول انتظار فوق 60 دقيقة'), value: base.firstBreachInHours !== undefined ? L(`in ${base.firstBreachInHours} h`, `خلال ${base.firstBreachInHours} ساعة`) : L('none', 'لا يوجد'), tone: 'warning' },
      { label: L('On-time performance today', 'الانضباط اليوم'), value: pct(r.todayOtp), tone: 'positive' },
    ],
    evidenceRefs: ['airports.flight_schedule', 'airports.passenger_processing', 'airports.ops_daily'],
  }
}

/* ---------------- SAR + MoTLS mobility ---------------- */

export interface MobilityAssessment {
  peakRailDemand: number
  railSeats: number
  railGapPeak: number
  peakBusDemand: number
  busSeats: number
  busGapPeak: number
  maxOnwardWaitMin: number
  peakDate: string
}

export function assessMobility(): ToolResult<MobilityAssessment> {
  const base = simulate()
  const pk = base.days.reduce((a, b) => (b.railDemand > a.railDemand ? b : a))
  const data: MobilityAssessment = {
    peakRailDemand: pk.railDemand,
    railSeats: pk.railSeats,
    railGapPeak: pk.railDemand - pk.railSeats,
    peakBusDemand: pk.busDemand,
    busSeats: pk.busSeats,
    busGapPeak: pk.busDemand - pk.busSeats,
    maxOnwardWaitMin: base.maxOnwardWaitMin,
    peakDate: pk.date,
  }
  return {
    data,
    inputs: [
      { label: L('Station', 'المحطة'), value: 'HHR-KAIA' },
      { label: L('Corridor', 'الممر'), value: L('Jeddah airport → Makkah / Madinah', 'مطار جدة ← مكة / المدينة') },
    ],
    findings: [
      { label: L('Rail demand vs seats (peak)', 'الطلب على القطار مقابل المقاعد (الذروة)'), value: `${n0(pk.railDemand)} / ${n0(pk.railSeats)}`, tone: 'warning' },
      { label: L('Bus demand vs seats (peak)', 'الطلب على الحافلات مقابل المقاعد (الذروة)'), value: `${n0(pk.busDemand)} / ${n0(pk.busSeats)}`, tone: 'warning' },
      { label: L('Longest onward wait', 'أطول انتظار للنقل'), value: L(`${base.maxOnwardWaitMin} min`, `${base.maxOnwardWaitMin} دقيقة`), tone: base.maxOnwardWaitMin > ONWARD_STANDARD_MIN ? 'critical' : 'neutral' },
    ],
    evidenceRefs: ['sar.haramain_seats', 'sar.station_demand', 'motls.hajj_bus_plan'],
  }
}

/* ---------------- SAL cargo ---------------- */

export interface CargoAssessment {
  peakCargoT: number
  capacityT: number
  peakGseUtil: number
  peakDate: string
}

export function assessCargo(): ToolResult<CargoAssessment> {
  const base = simulate()
  const pk = base.days.reduce((a, b) => (b.cargoT > a.cargoT ? b : a))
  const gse = Math.max(...base.days.map((d) => d.peakGseUtil))
  return {
    data: { peakCargoT: pk.cargoT, capacityT: CARGO_CAPACITY_T, peakGseUtil: gse, peakDate: pk.date },
    inputs: [{ label: L('Hub', 'المحور'), value: 'JED · SAL' }],
    findings: [
      { label: L('Peak cargo', 'ذروة الشحن'), value: L(`${n0(pk.cargoT)} t/day (${pct(pk.cargoT / CARGO_CAPACITY_T)})`, `${n0(pk.cargoT)} طن/يوم (${pct(pk.cargoT / CARGO_CAPACITY_T)})`) },
      { label: L('Shared ground equipment at peak hour', 'المعدات المشتركة في ساعة الذروة'), value: pct(gse), tone: gse > 0.92 ? 'critical' : 'warning' },
    ],
    evidenceRefs: ['sal.cargo_handling', 'sal.gse_pool', 'KB-CARGO-SHARED#P1'],
  }
}

/* ---------------- Matarat readiness ---------------- */

export interface ReadinessAssessment {
  works: { id: string; asset: Bilingual; from: string; to: string; loss: number; deferrable: boolean; owner: OrgId }[]
  deferrableLoss: number
  projects: { id: string; name: Bilingual; year: number }[]
}

export function assessReadiness(): ToolResult<ReadinessAssessment> {
  const works = MAINTENANCE.filter((m) => m.airportId === 'JED').map((m) => ({ id: m.id, asset: m.asset, from: m.fromDate, to: m.toDate, loss: m.capacityLoss, deferrable: m.deferrable, owner: m.owner }))
  const deferrableLoss = works.filter((w) => w.deferrable).reduce((s, w) => s + w.loss, 0)
  const projects = PROJECTS.filter((p) => p.airportId === 'JED' || p.airportId === 'TIF').map((p) => ({ id: p.id, name: p.name, year: p.plannedYear }))
  return {
    data: { works, deferrableLoss, projects },
    inputs: [{ label: L('Airport', 'المطار'), value: 'JED' }],
    findings: [
      ...works.map<KeyValue>((w) => ({ label: w.asset, value: L(`−${n0(w.loss)}/day · ${day(w.from)}–${day(w.to)}`, `−${n0(w.loss)}/يوم · ${day(w.from, true)}–${day(w.to, true)}`), tone: 'warning' })),
      { label: L('Deferrable capacity', 'طاقة قابلة للاستعادة بالتأجيل'), value: L(`${n0(deferrableLoss)} passengers/day`, `${n0(deferrableLoss)} مسافر/يوم`), tone: 'positive' },
    ],
    evidenceRefs: ['matarat.maintenance_plan', 'matarat.capital_projects', 'KB-MAINT-PEAK#P1'],
  }
}

/* ---------------- predictive risk ---------------- */

export interface RiskForecast {
  top: AirportRisk
  runnerUp: AirportRisk
  conventionalTop: AirportRisk
  breachEarliest?: number
  breachLatest?: number
  peakUtilLo: number
  peakUtilHi: number
}

export function forecastRisk(): ToolResult<RiskForecast> {
  const ranked = riskRanking()
  const u = uncertainty()
  const top = ranked[0]
  const data: RiskForecast = { top, runnerUp: ranked[1], conventionalTop: conventionalRanking()[0], breachEarliest: u.breachEarliest, breachLatest: u.breachLatest, peakUtilLo: u.peakUtilLo, peakUtilHi: u.peakUtilHi }
  const lead = [...top.contributions].sort((a, b) => b.points - a.points).slice(0, 3)
  return {
    data,
    inputs: [
      { label: L('Model', 'النموذج'), value: L('Seven-factor cross-entity risk score', 'مؤشر مخاطر متعدد الجهات من سبعة عوامل') },
      { label: L('Horizon', 'الأفق'), value: L('7 days', '7 أيام') },
    ],
    findings: [
      { label: L('Highest risk', 'أعلى خطر'), value: `${top.airportId} · ${top.score}/100`, tone: 'critical' },
      { label: L('Next', 'التالي'), value: `${ranked[1].airportId} · ${ranked[1].score}/100` },
      ...lead.map<KeyValue>((c) => ({ label: FACTORS[c.factor].label, value: `+${c.points.toFixed(1)}` })),
      { label: L('Breach window (P10–P90)', 'نافذة التجاوز (P10–P90)'), value: L(`${u.breachEarliest}–${u.breachLatest} h`, `${u.breachEarliest}–${u.breachLatest} ساعة`) },
    ],
    evidenceRefs: [...new Set(top.contributions.filter((c) => c.points > 0).map((c) => FACTORS[c.factor].dataset))],
  }
}

/* ---------------- decision simulation ---------------- */

export interface InterventionStudy {
  scenarios: { id: ScenarioId; result: SimResult }[]
  optimizedLevers: HajjLevers
  evaluated: number
}

export function studyInterventions(): ToolResult<InterventionStudy> {
  const ids: ScenarioId[] = ['none', 'airport', 'rail', 'coordinated', 'optimized']
  const scenarios = ids.map((id) => ({ id, result: runScenario(id) }))
  const opt = optimize()
  const s = (id: ScenarioId) => scenarios.find((x) => x.id === id)!.result
  return {
    data: { scenarios, optimizedLevers: opt.levers, evaluated: opt.evaluated },
    inputs: [
      { label: L('Scenarios', 'السيناريوهات'), value: String(ids.length) },
      { label: L('Packages searched', 'الحزم التي تم بحثها'), value: n0(opt.evaluated) },
    ],
    findings: ids.map<KeyValue>((id) => ({
      label: SCENARIO_LABEL[id],
      value: L(`max wait ${s(id).maxWaitMin} min · SAR ${s(id).costSarM}M`, `أقصى انتظار ${s(id).maxWaitMin} د · ${s(id).costSarM} مليون ريال`),
      tone: s(id).maxWaitMin <= WAIT_STANDARD_MIN && s(id).maxOnwardWaitMin <= ONWARD_STANDARD_MIN ? 'positive' : id === 'none' ? 'critical' : 'warning',
    })),
    evidenceRefs: ['airports.passenger_processing', 'sar.haramain_seats', 'motls.hajj_bus_plan', 'sal.gse_pool', 'matarat.maintenance_plan'],
  }
}

/* ---------------- governance and validation ---------------- */

export interface ValidationResult {
  passed: boolean
  checks: { label: Bilingual; ok: boolean }[]
  warnings: Bilingual[]
  approvals: { owner: OrgId; lever: Bilingual }[]
  references: string[]
}

export function validatePlan(levers: HajjLevers): ToolResult<ValidationResult> {
  const r = simulate(levers)
  const keys = (Object.keys(LEVERS) as LeverKey[]).filter((k) => Number(levers[k]) > 0)
  const withinCaps = keys.every((k) => Number(levers[k]) <= LEVERS[k].max)
  const deferOk = !levers.deferMaintenance || MAINTENANCE.filter((m) => m.airportId === 'JED').some((m) => m.deferrable)
  const leadOk = keys.every((k) => LEVERS[k].leadDays * 24 <= (r.firstBreachInHours ?? 999) + NOW_HOUR)
  const checks = [
    { label: L('Every lever within its feasible range', 'كل رافعة ضمن نطاقها الممكن'), ok: withinCaps },
    { label: L('Only deferrable maintenance is moved', 'تأجيل الصيانة القابلة للتأجيل فقط'), ok: deferOk },
    { label: L('Lead times fit before the first breach', 'المهل الزمنية تسبق أول تجاوز'), ok: leadOk },
    { label: L(`Processing wait within ${WAIT_STANDARD_MIN} min`, `انتظار المعالجة ضمن ${WAIT_STANDARD_MIN} دقيقة`), ok: r.maxWaitMin <= WAIT_STANDARD_MIN },
    { label: L(`Onward transport wait within ${ONWARD_STANDARD_MIN} min`, `انتظار النقل ضمن ${ONWARD_STANDARD_MIN} دقيقة`), ok: r.maxOnwardWaitMin <= ONWARD_STANDARD_MIN },
  ]
  const approvals = keys.map((k) => ({ owner: LEVERS[k].owner, lever: LEVERS[k].label }))
  const warnings: Bilingual[] = [
    ...r.warnings,
    L('Each measure requires approval by its accountable organisation before execution.', 'يتطلب كل إجراء اعتماد الجهة المسؤولة قبل التنفيذ.'),
    L('Demand is a forecast: the P10–P90 band moves the first breach by about a day either way.', 'الطلب توقع: نطاق P10–P90 يحرك أول تجاوز بنحو يوم في أي اتجاه.'),
  ]
  if (levers.deferMaintenance) warnings.push(L('Deferring the e-gate works needs a recorded asset-risk assessment (Matarat).', 'تأجيل أعمال البوابات يتطلب تقييماً موثقاً لمخاطر الأصول (مطارات).'))
  const passed = checks.every((c) => c.ok)
  const refs = ['KB-HAJJ-COORD#P2', 'KB-PROCESSING#P1', ...(levers.deferMaintenance ? ['KB-MAINT-PEAK#P1'] : []), ...(levers.railPct ? ['KB-RAIL-CAP#P1'] : []), ...(levers.extraBuses ? ['KB-BUS-PLAN#P1'] : []), ...(levers.redistributePct ? ['KB-HAJJ-COORD#P3'] : [])]
  return {
    data: { passed, checks, warnings, approvals, references: refs },
    inputs: [{ label: L('Package', 'الحزمة'), value: keys.map((k) => k).join(', ') || '—' }],
    findings: checks.map<KeyValue>((c) => ({ label: c.label, value: c.ok ? L('pass', 'ناجح') : L('fail', 'غير ناجح'), tone: c.ok ? 'positive' : 'critical' })),
    evidenceRefs: refs,
  }
}

/* ---------------- executive action plan ---------------- */

export interface PlanAction {
  owner: OrgId
  action: Bilingual
  priority: 'P1' | 'P2' | 'P3'
  byHours: number
  benefit: Bilingual
}

export interface ActionPlan {
  id: string
  createdUtc: string
  runId?: string
  title: Bilingual
  summary: Bilingual
  risks: Bilingual[]
  factors: Bilingual[]
  impact: Bilingual[]
  actions: PlanAction[]
  benefits: Bilingual[]
  uncertainties: Bilingual[]
  kpis: Bilingual[]
  evidence: string[]
  dataVersion: string
  validated: boolean
}

const ACTION_TEXT: Record<LeverKey, (v: number) => Bilingual> = {
  railPct: (v) => L(`Add about ${v}% Haramain seats at the airport station from day 2 (extra services and released intermediate seats)`, `إضافة نحو ${v}% من مقاعد قطار الحرمين في محطة المطار من اليوم الثاني (رحلات إضافية ومقاعد وسيطة)`),
  staffingPct: (v) => L(`Raise passenger processing capacity by ${v}% through additional officers and counters from day 1`, `رفع طاقة معالجة المسافرين بنسبة ${v}% عبر موظفين وكاونترات إضافية من اليوم الأول`),
  deferMaintenance: () => L('Defer the e-gate bank and baggage-belt works until after the departures peak', 'تأجيل أعمال البوابات الإلكترونية وسيور الأمتعة إلى ما بعد ذروة المغادرة'),
  redistributePct: (v) => L(`Offer ${v}% of eligible pilgrim arrivals to Madinah, Taif and Yanbu, within their spare capacity`, `عرض ${v}% من رحلات الحجاج المؤهلة على المدينة والطائف وينبع ضمن طاقتها الفائضة`),
  smoothingPct: (v) => L(`Retime arrival banks to flatten the peak by ${v}% (slot coordination with carriers)`, `إعادة جدولة موجات الوصول لتسطيح الذروة بنسبة ${v}% (تنسيق الفتحات مع الناقلين)`),
  cargoNightShift: () => L('Move non-urgent cargo handling to the 00:00–06:00 shift to free shared equipment', 'نقل مناولة الشحن غير العاجل إلى نوبة 00:00–06:00 لتحرير المعدات المشتركة'),
  extraBuses: (v) => L(`Activate ${n0(v)} additional Hajj bus departures a day from the airport`, `تفعيل ${n0(v)} رحلة حافلات حج إضافية يومياً من المطار`),
}

let planSeq = 0

export function buildActionPlan(runId?: string, clockUtc = '2027-05-02T07:00:00Z'): ToolResult<ActionPlan> {
  const base = simulate()
  const opt = optimize()
  const v = validatePlan(opt.levers).data
  const risk = riskOf('JED')
  const conv = conventionalRanking()[0]
  const mob = assessMobility().data
  const cargo = assessCargo().data
  const keys = (Object.keys(LEVERS) as LeverKey[]).filter((k) => Number(opt.levers[k]) > 0)
  const breach = base.firstBreachInHours ?? 0
  const actions: PlanAction[] = keys
    .map((k) => {
      const val = Number(opt.levers[k])
      const lead = LEVERS[k].leadDays * 24
      return {
        owner: LEVERS[k].owner,
        action: ACTION_TEXT[k](val),
        priority: (lead >= 48 ? 'P1' : 'P2') as PlanAction['priority'],
        byHours: Math.max(6, Math.min(breach, lead || 12)),
        benefit: LEVERS[k].constraint,
      }
    })
    .sort((a, b) => a.priority.localeCompare(b.priority) || a.byHours - b.byHours)
  actions.unshift({ owner: 'gaca', action: L('Convene the National Hajj Air Operations Cell and confirm owners for each measure', 'دعوة خلية العمليات الجوية الوطنية للحج وتأكيد مسؤول كل إجراء'), priority: 'P1', byHours: 12, benefit: L('Required at 105% forecast utilisation within 72 h', 'مطلوب عند إشغال متوقع 105% خلال 72 ساعة') })
  planSeq += 1
  const id = `PLAN-${String(planSeq).padStart(3, '0')}`
  const o = opt.result
  const data: ActionPlan = {
    id,
    createdUtc: clockUtc,
    runId,
    title: L('Operation Seamless Hajj · coordinated national action plan', 'عملية حج بلا عوائق · خطة العمل الوطنية المنسقة'),
    summary: L(
      `Today's report puts ${airportById(conv.airportId)!.city.en} first on delays, but the emerging risk is Jeddah. Forecast demand reaches ${pct(base.peakUtilisation)} of declared capacity on ${day(base.days[base.peakDay].date)}, with waits above ${WAIT_STANDARD_MIN} minutes from about ${breach} hours from now. A package of ${keys.length} coordinated measures across ${new Set(keys.map((k) => LEVERS[k].owner)).size} organisations keeps processing and onward waits within the threshold for an estimated SAR ${o.costSarM}M.`,
      `يضع تقرير اليوم ${airportById(conv.airportId)!.city.ar} في المقدمة من حيث التأخير، لكن الخطر الناشئ في جدة. يصل الطلب المتوقع إلى ${pct(base.peakUtilisation)} من الطاقة المعلنة في ${day(base.days[base.peakDay].date, true)}، مع انتظار يتجاوز ${WAIT_STANDARD_MIN} دقيقة بعد نحو ${breach} ساعة من الآن. حزمة من ${keys.length} إجراءات منسقة بين ${new Set(keys.map((k) => LEVERS[k].owner)).size} جهات تبقي انتظار المعالجة والنقل ضمن الحد بتكلفة تقديرية ${o.costSarM} مليون ريال.`,
    ),
    risks: [
      L(`Processing capacity breach at Jeddah: peak gap of ${n0(base.peakGap)} passengers a day`, `تجاوز طاقة المعالجة في جدة: فجوة ذروة ${n0(base.peakGap)} مسافر يومياً`),
      L(`Onward transport: rail demand ${n0(mob.peakRailDemand)} vs ${n0(mob.railSeats)} seats; buses ${n0(mob.peakBusDemand)} vs ${n0(mob.busSeats)} seats`, `النقل اللاحق: طلب القطار ${n0(mob.peakRailDemand)} مقابل ${n0(mob.railSeats)} مقعد؛ الحافلات ${n0(mob.peakBusDemand)} مقابل ${n0(mob.busSeats)} مقعد`),
      L(`Passenger experience index forecast to fall from ${risk.todayPxi} to ${risk.forecastPxi}`, `يتوقع تراجع مؤشر تجربة المسافر من ${risk.todayPxi} إلى ${risk.forecastPxi}`),
    ],
    factors: [...risk.contributions].sort((a, b) => b.points - a.points).filter((c) => c.points > 0).map((c) => L(`${orgById(FACTORS[c.factor].owner).short.en}: ${c.detail.en}`, `${orgById(FACTORS[c.factor].owner).short.ar}: ${c.detail.ar}`)),
    impact: [
      L(`Without intervention: waits up to ${base.maxWaitMin} min, ${base.hoursOverStandard} hours above the threshold, ${n0(base.displaced)} passengers on retimed or rebooked flights`, `دون تدخل: انتظار حتى ${base.maxWaitMin} دقيقة، و${base.hoursOverStandard} ساعة فوق الحد، و${n0(base.displaced)} مسافر على رحلات معاد جدولتها أو حجزها`),
      L(`Shared ground-handling equipment peaks at ${pct(cargo.peakGseUtil)} as SAL cargo reaches ${n0(cargo.peakCargoT)} t a day`, `تبلغ المعدات المشتركة ${pct(cargo.peakGseUtil)} مع وصول شحن سال إلى ${n0(cargo.peakCargoT)} طن يومياً`),
    ],
    actions,
    benefits: [
      L(`Maximum processing wait ${o.maxWaitMin} min (from ${base.maxWaitMin})`, `أقصى انتظار للمعالجة ${o.maxWaitMin} دقيقة (بدلاً من ${base.maxWaitMin})`),
      L(`Maximum onward wait ${o.maxOnwardWaitMin} min (from ${base.maxOnwardWaitMin})`, `أقصى انتظار للنقل ${o.maxOnwardWaitMin} دقيقة (بدلاً من ${base.maxOnwardWaitMin})`),
      L(`Experience index stays at ${o.minPxi} or above (from ${base.minPxi})`, `يبقى مؤشر التجربة عند ${o.minPxi} أو أعلى (بدلاً من ${base.minPxi})`),
    ],
    uncertainties: [...v.warnings.slice(1), ...ASSUMPTIONS.slice(2, 4)],
    kpis: [
      L('Hourly processing wait at Jeddah (target ≤ 60 min)', 'انتظار المعالجة كل ساعة في جدة (المستهدف ≤ 60 دقيقة)'),
      L('Haramain airport-station load factor', 'معامل الإشغال في محطة المطار لقطار الحرمين'),
      L('Bus forecourt queue length', 'طول طابور الحافلات في الساحة'),
      L('Shared ground-equipment utilisation (target ≤ 92%)', 'استخدام المعدات الأرضية المشتركة (المستهدف ≤ 92%)'),
      L('Passenger experience index (target ≥ 75)', 'مؤشر تجربة المسافر (المستهدف ≥ 75)'),
    ],
    evidence: [...new Set(['airports.flight_schedule', 'airports.passenger_processing', 'sar.haramain_seats', 'motls.hajj_bus_plan', 'sal.gse_pool', 'matarat.maintenance_plan', ...v.references])],
    dataVersion: DATA_VERSION,
    validated: v.passed,
  }
  return {
    data,
    inputs: [{ label: L('Package', 'الحزمة'), value: SCENARIO_LABEL.optimized }],
    findings: [
      { label: L('Plan', 'الخطة'), value: id },
      { label: L('Measures', 'الإجراءات'), value: String(actions.length) },
      { label: L('Organisations', 'الجهات'), value: String(new Set(actions.map((a) => a.owner)).size) },
      { label: L('Validated', 'تم التحقق'), value: v.passed ? L('yes', 'نعم') : L('with warnings', 'مع تنبيهات'), tone: v.passed ? 'positive' : 'warning' },
    ],
    evidenceRefs: data.evidence,
  }
}

/** Documents behind a question, for answers that quote policy. */
export function lookupKnowledge(q: string) {
  return retrieve(q, 3).map((r) => ({ ref: r.ref, title: r.doc.title, text: r.passage.text, kind: r.doc.kind, url: r.doc.url }))
}

export { airportById, kbRef, scenarioLevers }
