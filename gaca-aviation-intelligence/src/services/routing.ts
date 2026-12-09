import { EXPERTS, expertById, type ExpertDef, type ExpertId } from '../features/experts/catalog'
import type { ExpertTurnMemory, Intent } from './expert'
import { fold } from './nlu'

export function takes(expert: ExpertDef, intent: Intent): boolean {
  return expert.intents === 'all' || expert.intents.includes(intent)
}

/** The expert who owns each kind of question. */
const INTENT_OWNER: Partial<Record<Intent, ExpertId>> = {
  readiness: 'noura',
  capacity_limits: 'noura',
  accelerate_project: 'noura',
  passenger_experience: 'omar',
  rail_relation: 'omar',
  rail_scenario: 'omar',
  regulatory: 'omar',
  vision_track: 'sarah',
  invest_priority: 'sarah',
  connectivity: 'sarah',
  best_combo: 'sarah',
  action_plan: 'sarah',
  board_report: 'sarah',
  compare_interventions: 'sarah',
  cargo_impact: 'khalid',
  cargo_growth: 'khalid',
  cargo_scenario: 'khalid',
  forecast: 'reem',
  explain_model: 'reem',
  why_jeddah: 'reem',
}

const TOPICS: [ExpertId, string[]][] = [
  ['khalid', ['cargo', 'freight', 'logistics', 'tonnes', 'الشحن', 'البضائع', 'اللوجست']],
  ['omar', ['passenger', 'journey', 'complaint', 'experience', 'المسافر', 'رحله المسافر', 'الشكاوى', 'تجربه']],
  ['sarah', ['vision', '2030', 'strategy', 'invest', 'destination', 'رؤيه', 'الاستراتيج', 'الاستثمار', 'الوجهات']],
  ['noura', ['maintenance', 'project', 'readiness', 'expansion', 'الصيانه', 'المشروع', 'الجاهزيه', 'التوسعه']],
  ['reem', ['forecast', 'model', 'predict', 'accuracy', 'توقع', 'النموذج', 'التنبؤ', 'الدقه']],
  ['faisal', ['airport', 'delay', 'flight', 'المطار', 'التاخير', 'رحله']],
]

/** Expert whose subject the question is about, by its words alone. */
export function topicOwner(question: string): ExpertDef | undefined {
  const q = fold(question)
  const hit = TOPICS.find(([, words]) => words.some((w) => q.includes(fold(w))))
  return hit ? expertById(hit[0]) : undefined
}

/** The available expert best placed to answer, never the one already asked unless nobody else can. */
export function bestExpertFor(intent: Intent, question: string, current: ExpertId, _previous?: ExpertTurnMemory): ExpertDef {
  const candidates = [INTENT_OWNER[intent], intent === 'unknown' || intent === 'limit' ? topicOwner(question)?.id : undefined, 'faisal' as ExpertId]
  for (const id of candidates) {
    const e = id ? expertById(id) : undefined
    if (e && e.available && e.id !== current && takes(e, intent)) return e
  }
  return EXPERTS.find((e) => e.available && e.id !== current && takes(e, intent)) ?? expertById('faisal')
}
