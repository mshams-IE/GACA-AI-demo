import type { AgentStepId, Bilingual } from '../../domain/types'
import type { Intent } from '../../services/expert'
import faisalImg from '../../assets/experts/grid.jpg'
import nouraImg from '../../assets/experts/asset.jpg'
import omarImg from '../../assets/experts/customer.jpg'
import sarahImg from '../../assets/experts/planning.jpg'
import khalidImg from '../../assets/experts/field.jpg'
import reemImg from '../../assets/experts/forecast.jpg'

export type ExpertId = 'faisal' | 'noura' | 'omar' | 'sarah' | 'khalid' | 'reem'
export type ExpertCategory = 'operations' | 'infrastructure' | 'passengers' | 'strategy' | 'logistics' | 'intelligence'

export interface ExpertDef {
  id: ExpertId
  available: boolean
  name: Bilingual
  persona: Bilingual
  category: ExpertCategory
  summary: Bilingual
  intro: Bilingual
  greeting: Bilingual
  /** Specialist agents this expert can call. */
  team: AgentStepId[]
  /** Question types it answers itself; anything else is handed to the expert who owns it. */
  intents: Intent[] | 'all'
  /** Organisations whose data the expert works with most. */
  sources: Bilingual[]
  starters: Bilingual[]
  skills: Bilingual[]
  portrait: string
}

const L = (en: string, ar: string): Bilingual => ({ en, ar })
const ALL: AgentStepId[] = ['orchestrator', 'airports', 'mobility', 'cargo', 'readiness', 'forecast', 'simulation', 'validation', 'briefing']
const ALWAYS: Intent[] = ['why', 'architecture', 'knowledge', 'unknown', 'clarify', 'limit', 'multi', 'airport_status']

export const EXPERTS: ExpertDef[] = [
  {
    id: 'faisal',
    available: true,
    name: L('National Aviation Intelligence Expert', 'خبير الذكاء الوطني للطيران'),
    persona: L('Faisal', 'فيصل'),
    category: 'operations',
    summary: L('National performance, airport operations, disruptions and cross-entity intelligence', 'الأداء الوطني وعمليات المطارات والاضطرابات والذكاء المشترك بين الجهات'),
    intro: L(
      'Your lead expert for the national aviation picture. Ask about any airport, today or the week ahead, and I bring in the specialists who read each organisation’s data to work it out with you.',
      'خبيرك الرئيسي للصورة الوطنية للطيران. اسأل عن أي مطار، اليوم أو الأسبوع القادم، وسأستدعي المختصين الذين يقرؤون بيانات كل جهة للعمل عليه معك.',
    ),
    greeting: L('Good morning. I am following the national network and the Hajj run-up. What would you like to know?', 'صباح الخير. أتابع الشبكة الوطنية والاستعداد لموسم الحج. ماذا تود أن تعرف؟'),
    team: ALL,
    intents: 'all',
    sources: [L('All five providers', 'جميع الجهات الخمس')],
    starters: [
      L("Give me today's national aviation executive briefing", 'أعطني ملخصاً تنفيذياً عن أداء قطاع الطيران في المملكة'),
      L('Which airports require my immediate attention?', 'أي المطارات تتطلب انتباهي الفوري؟'),
      L('Why should we prioritise Jeddah over Riyadh?', 'لماذا يجب إعطاء الأولوية لمطار جدة مقارنة بمطار الرياض؟'),
      L('What will happen if we do not intervene?', 'ماذا سيحدث إذا لم نتدخل؟'),
      L('What is the best combination of feasible interventions?', 'ما أفضل مزيج من التدخلات الممكنة؟'),
      L('Prepare a coordinated national action plan', 'أعد خطة تنفيذية وطنية متكاملة'),
    ],
    skills: [L('national picture', 'الصورة الوطنية'), L('airports', 'المطارات'), L('disruptions', 'الاضطرابات'), L('action plans', 'خطط العمل')],
    portrait: faisalImg,
  },
  {
    id: 'noura',
    available: true,
    name: L('Airport Infrastructure & Readiness Expert', 'خبيرة البنية التحتية وجاهزية المطارات'),
    persona: L('Noura', 'نورة'),
    category: 'infrastructure',
    summary: L('Matarat infrastructure, maintenance, capacity and expansion programmes', 'بنية مطارات التحتية والصيانة والطاقة وبرامج التوسعة'),
    intro: L(
      'I look after readiness: what capacity is really available, which works take it away, and which expansion programmes add it back, and when.',
      'أتابع الجاهزية: ما الطاقة المتاحة فعلاً، وأي الأعمال تنتقص منها، وأي برامج التوسعة تعيدها ومتى.',
    ),
    greeting: L('Hello. Shall we look at readiness at a specific airport, or across the network?', 'مرحباً. هل ننظر في جاهزية مطار معين أم على مستوى الشبكة؟'),
    team: ['orchestrator', 'airports', 'readiness', 'forecast'],
    intents: ['readiness', 'capacity_limits', 'accelerate_project', 'invest_priority', 'attention', 'hajj_risks', 'resilience', ...ALWAYS],
    sources: [L('Matarat', 'مطارات'), L('Airports', 'المطارات')],
    starters: [
      L('How can Matarat improve airport readiness?', 'كيف يمكن لمطارات تحسين جاهزية المطارات؟'),
      L('Which airports will reach their capacity limits before 2030?', 'أي المطارات ستصل إلى حدود طاقتها قبل 2030؟'),
      L('What maintenance affects Jeddah during the Hajj peak?', 'ما الصيانة التي تؤثر على جدة خلال ذروة الحج؟'),
      L('What is the impact of accelerating King Salman International Airport?', 'ما أثر تسريع مطار الملك سلمان الدولي؟'),
    ],
    skills: [L('readiness', 'الجاهزية'), L('maintenance', 'الصيانة'), L('capacity', 'الطاقة'), L('expansion', 'التوسعة')],
    portrait: nouraImg,
  },
  {
    id: 'omar',
    available: true,
    name: L('Passenger Experience & Mobility Expert', 'خبير تجربة المسافر والتنقل'),
    persona: L('Omar', 'عمر'),
    category: 'passengers',
    summary: L('Passenger journeys, satisfaction, congestion, SAR rail and ground transport', 'رحلة المسافر والرضا والازدحام وقطار سار والنقل البري'),
    intro: L(
      'I follow the whole journey, from the aircraft door to the hotel: processing, baggage, the Haramain train and buses, and how passengers feel about it.',
      'أتابع الرحلة كاملة من باب الطائرة إلى الفندق: المعالجة والأمتعة وقطار الحرمين والحافلات، وانطباع المسافرين عنها.',
    ),
    greeting: L('Hello. Shall we start with the passenger journey at Jeddah or across the Kingdom?', 'مرحباً. هل نبدأ برحلة المسافر في جدة أم على مستوى المملكة؟'),
    team: ['orchestrator', 'airports', 'mobility', 'simulation'],
    intents: ['passenger_experience', 'rail_relation', 'rail_scenario', 'hajj_risks', 'no_intervention', 'regulatory', 'compare_interventions', ...ALWAYS],
    sources: [L('SAR', 'سار'), L('MoTLS', 'وزارة النقل'), L('Airports', 'المطارات')],
    starters: [
      L('What is the relationship between airport arrivals and SAR railway capacity?', 'ما العلاقة بين القادمين إلى المطار وطاقة قطارات سار؟'),
      L('Evaluate the impact of increasing rail capacity by 20%', 'قيّم أثر زيادة طاقة القطار بنسبة 20%'),
      L('Which airports have the greatest passenger experience improvement opportunities?', 'أي المطارات لديها أكبر فرص لتحسين تجربة المسافر؟'),
      L('How does onward transport affect the passenger journey?', 'كيف يؤثر النقل اللاحق على رحلة المسافر؟'),
    ],
    skills: [L('passenger journey', 'رحلة المسافر'), L('Haramain rail', 'قطار الحرمين'), L('buses', 'الحافلات'), L('satisfaction', 'الرضا')],
    portrait: omarImg,
  },
  {
    id: 'sarah',
    available: true,
    name: L('Strategic Planning & Vision 2030 Expert', 'خبيرة التخطيط الاستراتيجي ورؤية 2030'),
    persona: L('Sarah', 'سارة'),
    category: 'strategy',
    summary: L('National targets, long-term demand, investment priorities and scenario planning', 'المستهدفات الوطنية والطلب طويل الأجل وأولويات الاستثمار وتخطيط السيناريوهات'),
    intro: L(
      'I connect today’s decisions to the 2030 ambition: where demand is heading, where capacity runs out, and which investments and interventions move the needle most.',
      'أربط قرارات اليوم بطموح 2030: إلى أين يتجه الطلب، وأين تنفد الطاقة، وأي الاستثمارات والتدخلات تحدث الفرق الأكبر.',
    ),
    greeting: L('Hello. Shall we look at the 2030 trajectory or at a decision in front of you?', 'مرحباً. هل ننظر في المسار نحو 2030 أم في قرار أمامك؟'),
    team: ['orchestrator', 'forecast', 'readiness', 'simulation', 'validation', 'briefing'],
    intents: ['vision_track', 'capacity_limits', 'invest_priority', 'accelerate_project', 'connectivity', 'compare_interventions', 'best_combo', 'action_plan', 'board_report', 'cargo_growth', 'briefing_today', ...ALWAYS],
    sources: [L('GACA strategy', 'استراتيجية الهيئة'), L('Matarat', 'مطارات'), L('MoTLS', 'وزارة النقل')],
    starters: [
      L('Are we on track to achieve 330 million annual passengers by 2030?', 'هل نحن على المسار الصحيح لتحقيق 330 مليون مسافر سنوياً بحلول 2030؟'),
      L('Where should we prioritise future infrastructure investments?', 'أين يجب أن نعطي الأولوية لاستثمارات البنية التحتية المستقبلية؟'),
      L('Which international markets present connectivity opportunities?', 'ما الأسواق الدولية التي تمثل فرصاً للربط؟'),
      L('Generate a board-level executive report', 'أعد تقريراً تنفيذياً لمجلس الإدارة'),
    ],
    skills: [L('Vision 2030', 'رؤية 2030'), L('forecasts', 'التوقعات'), L('investment', 'الاستثمار'), L('scenarios', 'السيناريوهات')],
    portrait: sarahImg,
  },
  {
    id: 'khalid',
    available: true,
    name: L('Cargo & Logistics Expert', 'خبير الشحن والخدمات اللوجستية'),
    persona: L('Khalid', 'خالد'),
    category: 'logistics',
    summary: L('SAL operations, air cargo, logistics capacity and national cargo growth', 'عمليات سال والشحن الجوي والطاقة اللوجستية ونمو الشحن الوطني'),
    intro: L(
      'I follow every tonne: SAL handling capacity, warehouses, dwell times, and how cargo competes with passengers for shared ground resources.',
      'أتابع كل طن: طاقة مناولة سال والمستودعات وأزمنة البقاء، وكيف يتنافس الشحن مع المسافرين على موارد المناولة المشتركة.',
    ),
    greeting: L('Hello. Shall we look at cargo pressure during Hajj or the road to 4.5 million tonnes?', 'مرحباً. هل ننظر في ضغط الشحن خلال الحج أم في الطريق إلى 4.5 مليون طن؟'),
    team: ['orchestrator', 'cargo', 'forecast', 'simulation'],
    intents: ['cargo_impact', 'cargo_growth', 'cargo_scenario', 'resilience', ...ALWAYS],
    sources: [L('SAL', 'سال'), L('MoTLS', 'وزارة النقل')],
    starters: [
      L('How does SAL cargo workload affect airport operational resources?', 'كيف يؤثر حجم عمل شحن سال على موارد المطار التشغيلية؟'),
      L('Are we on track to achieve the national air cargo target?', 'هل نحن على المسار الصحيح لتحقيق مستهدف الشحن الجوي الوطني؟'),
      L('What would happen if cargo demand increased by 25%?', 'ماذا سيحدث لو زاد الطلب على الشحن بنسبة 25%؟'),
      L('Where are the emerging cargo bottlenecks?', 'أين تظهر اختناقات الشحن الناشئة؟'),
    ],
    skills: [L('air cargo', 'الشحن الجوي'), L('SAL hubs', 'محاور سال'), L('warehouses', 'المستودعات'), L('logistics hub', 'المحور اللوجستي')],
    portrait: khalidImg,
  },
  {
    id: 'reem',
    available: true,
    name: L('Predictive Intelligence & Risk Expert', 'خبيرة الذكاء التنبؤي والمخاطر'),
    persona: L('Reem', 'ريم'),
    category: 'intelligence',
    summary: L('Forecasting, anomaly detection, risk scoring and early warnings across domains', 'التنبؤ وكشف الحالات الشاذة وتقييم المخاطر والإنذار المبكر عبر المجالات'),
    intro: L(
      'I run the models: demand forecasts, the cross-entity risk score and anomaly checks. I will always show you what drives a prediction and how sure we can be.',
      'أشغّل النماذج: توقعات الطلب ومؤشر المخاطر المشترك وفحوص الحالات الشاذة. وسأعرض لك دائماً ما يحرك التوقع ومدى الثقة فيه.',
    ),
    greeting: L('Hello. Which prediction would you like to examine?', 'مرحباً. أي توقع تود أن نفحصه؟'),
    team: ['orchestrator', 'airports', 'mobility', 'cargo', 'readiness', 'forecast', 'simulation'],
    intents: ['forecast', 'explain_model', 'attention', 'why_jeddah', 'hajj_risks', 'no_intervention', 'resilience', 'regulatory', 'vision_track', ...ALWAYS],
    sources: [L('All five providers', 'جميع الجهات الخمس'), L('ML models', 'نماذج التعلم الآلي')],
    starters: [
      L('What risks are expected during the upcoming Hajj season?', 'ما أبرز المخاطر المتوقعة خلال موسم الحج القادم؟'),
      L('Forecast passenger demand at Jeddah for the coming days', 'توقع الطلب على مطار جدة للأيام القادمة'),
      L('How accurate is the demand forecast?', 'ما مدى دقة توقعات الطلب؟'),
      L('Which operators should we prioritise for inspection?', 'أي المشغلين يجب إعطاؤهم الأولوية في التفتيش؟'),
    ],
    skills: [L('forecasting', 'التنبؤ'), L('risk scoring', 'تقييم المخاطر'), L('anomalies', 'الحالات الشاذة'), L('explainability', 'قابلية التفسير')],
    portrait: reemImg,
  },
]

export const OWNER = L('GACA · National Aviation Intelligence', 'الهيئة · الذكاء الوطني للطيران')

export const expertById = (id?: string) => EXPERTS.find((e) => e.id === id) ?? EXPERTS[0]

export const CATEGORY_LABEL: Record<ExpertCategory, Bilingual> = {
  operations: L('Operations', 'العمليات'),
  infrastructure: L('Infrastructure', 'البنية التحتية'),
  passengers: L('Passengers', 'المسافرون'),
  strategy: L('Strategy', 'الاستراتيجية'),
  logistics: L('Logistics', 'اللوجستيات'),
  intelligence: L('Intelligence', 'الذكاء التنبؤي'),
}
