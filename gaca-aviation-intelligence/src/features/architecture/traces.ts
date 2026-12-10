import { storyFacts } from '../../domain/facts'
import type { AgentRun, AgentStepId, Bilingual } from '../../domain/types'
import { classify } from '../../services/expert'
import { STEP_TOOL } from '../../services/orchestrator'
import { dayLabel } from '../../domain/dates'

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export interface TraceHop {
  nodes: string[]
  edges: string[]
  title: Bilingual
  detail: Bilingual
  code?: string
  ms: number
  /** Measured duration from an actual run, when available. */
  measuredMs?: number
}

export interface Trace {
  id: 'hajj' | 'question'
  title: Bilingual
  hops: TraceHop[]
  finale?: { label: Bilingual; value: number }
}

/** From five providers' records to the Jeddah warning, hop by hop; every figure comes from the models. */
export function hajjTrace(): Trace {
  const f = storyFacts()
  return {
    id: 'hajj',
    title: L('Trace the Jeddah early warning', 'تتبع الإنذار المبكر لجدة'),
    finale: { label: L('hours of warning before the breach', 'ساعة إنذار قبل التجاوز'), value: f.breachInHours },
    hops: [
      {
        nodes: ['airports', 'sar', 'motls', 'sal', 'matarat'],
        edges: [],
        title: L('Five organisations, five datasets', 'خمس جهات وخمس مجموعات بيانات'),
        detail: L('Schedules, Haramain seats, the bus plan, cargo handling and maintenance windows arrive separately.', 'تصل الجداول ومقاعد الحرمين وخطة الحافلات ومناولة الشحن ونوافذ الصيانة بشكل منفصل.'),
        code: 'airports · sar · motls · sal · matarat',
        ms: 1600,
      },
      {
        nodes: ['nifi'],
        edges: ['airports-nifi', 'sar-nifi', 'motls-nifi', 'sal-nifi', 'matarat-nifi'],
        title: L('Ingested with provenance', 'استيعاب مع تتبع المصدر'),
        detail: L('DataFlow stamps each record with its source and time, under SDX policies.', 'يختم تدفق البيانات كل سجل بمصدره ووقته ضمن سياسات SDX.'),
        code: 'flow: provider-feeds',
        ms: 1300,
      },
      {
        nodes: ['cde', 'iceberg'],
        edges: ['nifi-cde', 'cde-iceberg', 'nifi-kafka', 'kafka-iceberg'],
        title: L('Joined on airport, date and hour', 'الربط بالمطار والتاريخ والساعة'),
        detail: L('One hourly Jeddah table across all five providers, versioned in Iceberg.', 'جدول ساعي واحد لجدة عبر الجهات الخمس، بإصدارات في Iceberg.'),
        code: 'iceberg: jed_hourly_joined',
        ms: 1600,
      },
      {
        nodes: ['models'],
        edges: ['iceberg-models'],
        title: L('Forecast and simulate', 'التنبؤ والمحاكاة'),
        detail: L(`Demand reaches ${Math.round(f.peakUtil * 100)}% of declared capacity on ${dayLabel(f.peakDate).en}; waits pass 60 minutes in ${f.breachInHours} hours.`, `يصل الطلب إلى ${Math.round(f.peakUtil * 100)}% من الطاقة المعلنة في ${dayLabel(f.peakDate).ar}؛ ويتجاوز الانتظار 60 دقيقة بعد ${f.breachInHours} ساعة.`),
        code: 'simulate(levers=none) · 216 hours',
        ms: 1800,
      },
      {
        nodes: ['agents', 'rag'],
        edges: ['models-agents', 'rag-agents', 'cdw-agents', 'iceberg-cdw'],
        title: L('Specialists build the case', 'المختصون يبنون الحالة'),
        detail: L(`Nine agents compare five scenarios and ${f.optimizedEvaluated.toLocaleString('en-US')} lever packages, then validate the cheapest that meets both thresholds.`, `يقارن تسعة وكلاء خمسة سيناريوهات و${f.optimizedEvaluated.toLocaleString('en-US')} حزمة روافع، ثم يتحققون من أقلها تكلفة مع الوفاء بالحدين.`),
        code: 'forecast → simulation → validation',
        ms: 1800,
      },
      {
        nodes: ['inference', 'expert', 'briefs'],
        edges: ['agents-inference', 'agents-expert', 'agents-briefs'],
        title: L('Warning and plan, for human approval', 'إنذار وخطة للاعتماد البشري'),
        detail: L(`The executive sees the Jeddah warning and a SAR ${f.scenarios.optimized.costSarM}M action plan with an owner for every measure.`, `يرى التنفيذي إنذار جدة وخطة عمل بتكلفة ${f.scenarios.optimized.costSarM} مليون ريال مع مسؤول لكل إجراء.`),
        ms: 1600,
      },
    ],
  }
}

const TOOL_NODES: Record<AgentStepId, string[]> = {
  orchestrator: ['flink', 'iceberg'],
  airports: ['cdw'],
  mobility: ['iceberg'],
  cargo: ['iceberg'],
  readiness: ['cdw'],
  forecast: ['models'],
  simulation: ['models'],
  validation: ['sdx', 'rag'],
  briefing: ['inference', 'briefs'],
}

function stepMs(run: AgentRun | undefined, ids: AgentStepId[]) {
  if (!run) return undefined
  const d = ids.map((id) => {
    const s = run.steps.find((x) => x.id === id)
    return s?.startedAtMs && s.finishedAtMs ? s.finishedAtMs - s.startedAtMs : 0
  })
  const m = Math.max(...d)
  return m > 0 ? m : undefined
}

export function questionTrace(question: string, run?: AgentRun): Trace {
  const intent = classify(question)
  const tools = (ids: AgentStepId[]) => ids.map((id) => STEP_TOOL[id]).join(' · ')
  const usable = run && run.state === 'completed' ? run : undefined
  return {
    id: 'question',
    title: L('Trace a question', 'تتبع سؤال'),
    hops: [
      { nodes: ['expert'], edges: [], title: L('The question arrives', 'وصول السؤال'), detail: L(question, question), ms: 1300 },
      { nodes: ['agents', 'inference'], edges: ['agents-expert', 'agents-inference'], title: L('Understood and routed', 'الفهم والتوجيه'), detail: L('The orchestrator recognises the question type and picks the specialists it needs.', 'يتعرف المنسق على نوع السؤال ويختار المختصين اللازمين.'), code: `intent: ${intent}`, ms: 1500 },
      { nodes: ['agents', ...TOOL_NODES.orchestrator], edges: ['flink-agents'], title: L('Context', 'السياق'), detail: L('Clock, data snapshot and airport in scope.', 'الوقت ولقطة البيانات والمطار ضمن النطاق.'), code: tools(['orchestrator']), ms: 1300, measuredMs: stepMs(usable, ['orchestrator']) },
      {
        nodes: ['agents', 'iceberg', 'cdw'],
        edges: ['cdw-agents', 'iceberg-cdw'],
        title: L('Four specialists read provider data', 'أربعة مختصين يقرؤون بيانات الجهات'),
        detail: L('Airports, rail and ground, cargo and readiness run in parallel.', 'تعمل المطارات والقطار والنقل والشحن والجاهزية بالتوازي.'),
        code: tools(['airports', 'mobility', 'cargo', 'readiness']),
        ms: 1800,
        measuredMs: stepMs(usable, ['airports', 'mobility', 'cargo', 'readiness']),
      },
      {
        nodes: ['agents', 'models', 'sdx'],
        edges: ['models-agents', 'iceberg-models', 'sdx-rag'],
        title: L('Forecast, simulate and validate', 'التنبؤ والمحاكاة والتحقق'),
        detail: L('Models give timing and options; validation checks thresholds and constraints.', 'تعطي النماذج التوقيت والخيارات؛ ويتحقق التحقق من الحدود والقيود.'),
        code: tools(['forecast', 'simulation', 'validation']),
        ms: 1600,
        measuredMs: stepMs(usable, ['forecast', 'simulation', 'validation']),
      },
      { nodes: ['inference', 'expert', 'briefs'], edges: ['agents-inference', 'agents-expert', 'agents-briefs'], title: L('Grounded answer', 'إجابة مُسندة'), detail: L('Every figure in the answer is checked against tool results before it is shown.', 'يُطابق كل رقم في الإجابة مع نتائج الأدوات قبل عرضه.'), ms: 1600 },
    ],
  }
}

export interface LineageItem {
  node: string
  label: Bilingual
  detail: Bilingual
}

/** Where the headline figure in the action plan comes from, back to the provider records. */
export function lineageChain(_clockMs?: number): LineageItem[] {
  const f = storyFacts()
  return [
    { node: 'briefs', label: L(`Breach in ${f.breachInHours} h in the action plan`, `تجاوز خلال ${f.breachInHours} ساعة في خطة العمل`), detail: L('Plan section “Risks”', 'قسم «المخاطر» في الخطة') },
    { node: 'agents', label: L('forecast_risk · study_interventions', 'forecast_risk · study_interventions'), detail: L('Predictive and simulation specialists', 'مختصا التنبؤ والمحاكاة') },
    { node: 'models', label: L('Hourly capacity model', 'نموذج الطاقة الساعي'), detail: L(`Peak ${Math.round(f.peakUtil * 100)}% on ${dayLabel(f.peakDate).en}`, `الذروة ${Math.round(f.peakUtil * 100)}% في ${dayLabel(f.peakDate).ar}`) },
    { node: 'iceberg', label: L('airports.passenger_processing ⋈ sar.haramain_seats ⋈ motls.hajj_bus_plan', 'airports.passenger_processing ⋈ sar.haramain_seats ⋈ motls.hajj_bus_plan'), detail: L('Joined on airport, date and hour', 'مربوطة بالمطار والتاريخ والساعة') },
    { node: 'airports', label: L('Jeddah schedule and processing', 'جدول جدة والمعالجة'), detail: L('Provider record', 'سجل الجهة المزودة') },
  ]
}
