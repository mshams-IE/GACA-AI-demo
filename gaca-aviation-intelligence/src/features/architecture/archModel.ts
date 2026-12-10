import type { Bilingual } from '../../domain/types'

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export type LaneId = 'sources' | 'dataflow' | 'streaming' | 'lakehouse' | 'ai' | 'experience'
export type FlowKind = 'telemetry' | 'event' | 'batch' | 'ai' | 'governance'
export type Deployment = 'private' | 'public' | 'hybrid'
export type BuildStatus = 'target' | 'reference' | 'inBuild'

export interface ArchComponent {
  id: string
  lane: LaneId | 'sdx'
  y: number
  icon: string
  product: string
  tag: string
  name: Bilingual
  role: Bilingual
  inSolution: Bilingual
  data: Bilingual[]
  powers?: { route: string; label: Bilingual }
  status: BuildStatus
}

export interface ArchLane {
  id: LaneId
  index: number
  title: Bilingual
  family: string
}

export interface ArchFlow {
  id: string
  source: string
  target: string
  kind: FlowKind
  bidirectional?: boolean
  label?: Bilingual
}

export const LANES: ArchLane[] = [
  { id: 'sources', index: 0, title: L('Ecosystem data providers', 'الجهات المزودة للبيانات'), family: '' },
  { id: 'dataflow', index: 1, title: L('Ingest and integrate', 'الاستيعاب والتكامل'), family: 'Cloudera DataFlow' },
  { id: 'streaming', index: 2, title: L('Real-time operations', 'العمليات اللحظية'), family: 'Cloudera Streaming' },
  { id: 'lakehouse', index: 3, title: L('Open data lakehouse', 'مستودع البيانات المفتوح'), family: 'Cloudera Lakehouse' },
  { id: 'ai', index: 4, title: L('Grounded AI', 'ذكاء اصطناعي مُسند'), family: 'Cloudera AI' },
  { id: 'experience', index: 5, title: L('Executive experience', 'التجربة التنفيذية'), family: '' },
]

export const LANE_W = 236
export const LANE_GAP = 44
export const LANE_H = 560
export const NODE_W = 206
export const SDX_Y = 600

const src = (id: string, y: number, icon: string, tag: string, name: Bilingual, role: Bilingual, inSolution: Bilingual, data: Bilingual[], powers?: ArchComponent['powers']): ArchComponent => ({
  id, lane: 'sources', y, icon, product: tag, tag, name, role, inSolution, data, powers, status: 'target',
})

export const COMPONENTS: ArchComponent[] = [
  src('airports', 24, 'plane', 'Airports', L('Airport operators', 'مشغلو المطارات'), L('Flight schedules, processing rates, queues and passenger feedback.', 'جداول الرحلات ومعدلات المعالجة والطوابير وآراء المسافرين.'), L('Jeddah arrival waves and processing capacity hour by hour.', 'موجات الوصول وطاقة المعالجة في جدة ساعة بساعة.'), [L('Flight schedule and ops, daily', 'جدول الرحلات والعمليات يومياً'), L('Passenger processing, hourly', 'معالجة المسافرين كل ساعة')], { route: '/overview', label: L('Command Center', 'مركز القيادة') }),
  src('matarat', 100, 'wrench', 'Matarat', L('Matarat Holding', 'مطارات القابضة'), L('Maintenance plans and capital projects.', 'خطط الصيانة والمشاريع الرأسمالية.'), L('E-gate and baggage works that remove capacity in the Hajj peak.', 'أعمال البوابات الإلكترونية والأمتعة التي تخفض الطاقة في ذروة الحج.'), [L('Maintenance plan', 'خطة الصيانة'), L('Capital projects', 'المشاريع الرأسمالية')], { route: '/strategy', label: L('Vision 2030 pipeline', 'خط مشاريع رؤية 2030') }),
  src('sar', 176, 'train', 'SAR', L('Saudi Arabia Railways', 'الخطوط الحديدية السعودية'), L('Haramain seat inventory and station demand.', 'مخزون مقاعد قطار الحرمين والطلب في المحطات.'), L('Seats at the airport station against pilgrims heading to Makkah.', 'المقاعد في محطة المطار مقابل الحجاج المتجهين إلى مكة.'), [L('Haramain seats, per service', 'مقاعد الحرمين لكل رحلة'), L('Station demand, hourly', 'الطلب في المحطات كل ساعة')], { route: '/ecosystem', label: L('Ecosystem', 'منظومة الجهات') }),
  src('motls', 252, 'bus', 'MoTLS', L('Ministry of Transport', 'وزارة النقل والخدمات اللوجستية'), L('Hajj bus plan and ground mobility KPIs.', 'خطة حافلات الحج ومؤشرات النقل البري.'), L('Bus departures from the airport and forecourt queues.', 'رحلات الحافلات من المطار وطوابير الساحة.'), [L('Hajj bus plan', 'خطة حافلات الحج'), L('Mobility KPIs', 'مؤشرات التنقل')]),
  src('sal', 328, 'package', 'SAL', L('Saudi Logistics Services (SAL)', 'الخدمات اللوجستية السعودية (سال)'), L('Cargo handling and the shared ground-equipment pool.', 'مناولة الشحن ومعدات الخدمات الأرضية المشتركة.'), L('Cargo peaks competing with baggage for shared equipment.', 'ذروة الشحن التي تنافس الأمتعة على المعدات المشتركة.'), [L('Cargo handling, daily', 'مناولة الشحن يومياً'), L('GSE pool use, hourly', 'استخدام المعدات كل ساعة')], { route: '/strategy', label: L('Logistics hub', 'المركز اللوجستي') }),
  src('gaca', 404, 'landmark', 'GACA', L('GACA', 'الهيئة العامة للطيران المدني'), L('Strategic KPIs, slots, compliance and published targets.', 'المؤشرات الاستراتيجية والفتحات والامتثال والمستهدفات المنشورة.'), L('Vision 2030 targets and passenger-rights compliance.', 'مستهدفات رؤية 2030 والامتثال لحقوق المسافرين.'), [L('Strategic KPIs', 'المؤشرات الاستراتيجية'), L('Compliance records', 'سجلات الامتثال')], { route: '/strategy', label: L('Regulatory intelligence', 'الذكاء التنظيمي') }),
  {
    id: 'nifi', lane: 'dataflow', y: 236, icon: 'workflow', product: 'Cloudera DataFlow', tag: 'NiFi',
    name: L('DataFlow (NiFi)', 'تدفق البيانات (NiFi)'),
    role: L('Secure, governed ingestion from each organisation, batch and streaming.', 'استيعاب آمن ومحكوم من كل جهة، دفعياً ولحظياً.'),
    inSolution: L('Already brings provider data into the GACA lakehouse; extended with SAR and MoTLS feeds.', 'يجلب بيانات الجهات إلى مستودع الهيئة؛ ويُوسع بتغذيات سار ووزارة النقل.'),
    data: [L('Connectors per provider', 'موصلات لكل جهة'), L('Provenance per record', 'تتبع أصل لكل سجل')],
    status: 'reference',
  },
  {
    id: 'kafka', lane: 'streaming', y: 146, icon: 'layers', product: 'Cloudera Streaming', tag: 'Kafka',
    name: L('Streams Messaging (Kafka)', 'الرسائل اللحظية (Kafka)'),
    role: L('Real-time events from airports, rail and buses.', 'أحداث لحظية من المطارات والقطار والحافلات.'),
    inSolution: L('Hourly queues and seat releases as they happen.', 'الطوابير الساعية وإتاحة المقاعد لحظة حدوثها.'),
    data: [L('Operational events', 'الأحداث التشغيلية')],
    status: 'inBuild',
  },
  {
    id: 'flink', lane: 'streaming', y: 326, icon: 'zap', product: 'Cloudera Streaming', tag: 'Flink',
    name: L('Stream Processing (Flink)', 'معالجة التدفق (Flink)'),
    role: L('Continuous rules that flag emerging pressure.', 'قواعد مستمرة ترصد الضغط الناشئ.'),
    inSolution: L('Raises the Jeddah watch when forecast utilisation crosses 100%.', 'يرفع مراقبة جدة عندما يتجاوز الإشغال المتوقع 100%.'),
    data: [L('Threshold rules', 'قواعد الحدود')],
    status: 'inBuild',
  },
  {
    id: 'cde', lane: 'lakehouse', y: 76, icon: 'cog', product: 'Cloudera Data Engineering', tag: 'Spark',
    name: L('Data Engineering (Spark)', 'هندسة البيانات (Spark)'),
    role: L('Curates and joins provider data on shared keys (airport, date, hour).', 'يجهز بيانات الجهات ويربطها بمفاتيح مشتركة (المطار، التاريخ، الساعة).'),
    inSolution: L('One hourly Jeddah table across five organisations.', 'جدول ساعي واحد لجدة عبر خمس جهات.'),
    data: [L('Curated joins', 'ربط مجهز')],
    status: 'reference',
  },
  {
    id: 'iceberg', lane: 'lakehouse', y: 236, icon: 'database', product: 'Apache Iceberg', tag: 'Iceberg',
    name: L('Open tables (Iceberg)', 'الجداول المفتوحة (Iceberg)'),
    role: L('One governed copy with time travel.', 'نسخة واحدة محكومة مع الرجوع الزمني.'),
    inSolution: L('The 15 datasets the experts read, versioned by snapshot.', 'مجموعات البيانات الخمس عشرة التي يقرؤها الخبراء، بإصدارات لقطات.'),
    data: [L('15 tables, 5 providers', '15 جدولاً من 5 جهات')],
    status: 'reference',
  },
  {
    id: 'cdw', lane: 'lakehouse', y: 396, icon: 'table', product: 'Cloudera Data Warehouse', tag: 'Impala',
    name: L('Data Warehouse', 'مستودع البيانات'),
    role: L('Fast SQL for reports and agent tools.', 'استعلامات SQL سريعة للتقارير وأدوات الوكلاء.'),
    inSolution: L("Today's report and every figure the experts quote.", 'التقرير الحالي وكل رقم يذكره الخبراء.'),
    data: [L('Report views', 'عروض التقارير')],
    status: 'reference',
  },
  {
    id: 'inference', lane: 'ai', y: 56, icon: 'sparkles', product: 'Cloudera AI Inference', tag: 'AI Inference',
    name: L('AI Inference (LLM)', 'استدلال الذكاء الاصطناعي (نموذج لغوي)'),
    role: L('Private language model endpoint, inside the Kingdom.', 'نقطة نموذج لغوي خاصة داخل المملكة.'),
    inSolution: L('Phrases answers in Arabic and English from tool results only.', 'يصوغ الإجابات بالعربية والإنجليزية من نتائج الأدوات فقط.'),
    data: [L('Configured by environment variables', 'يُضبط بمتغيرات البيئة')],
    status: 'inBuild',
  },
  {
    id: 'agents', lane: 'ai', y: 186, icon: 'bot', product: 'Cloudera AI Agent Studio', tag: 'Agent Studio',
    name: L('Agent orchestration', 'تنسيق الوكلاء'),
    role: L('Nine specialists coordinated by an orchestrator.', 'تسعة مختصين ينسقهم منسق.'),
    inSolution: L('Airports, mobility, cargo, readiness, forecast, simulation, validation and briefing.', 'المطارات والتنقل والشحن والجاهزية والتنبؤ والمحاكاة والتحقق والإحاطة.'),
    data: [L('Tool calls with evidence', 'استدعاءات أدوات مع الأدلة')],
    powers: { route: '/overview', label: L('AI Aviation Team', 'فريق الطيران الذكي') },
    status: 'inBuild',
  },
  {
    id: 'models', lane: 'ai', y: 316, icon: 'activity', product: 'Cloudera AI Workbench', tag: 'AI Workbench',
    name: L('Predictive models', 'النماذج التنبؤية'),
    role: L('Forecasts, risk scores and the hourly capacity simulation.', 'التوقعات ودرجات المخاطر ومحاكاة الطاقة الساعية.'),
    inSolution: L('Breach timing, P10–P90 bands and the optimised intervention package.', 'توقيت التجاوز ونطاقات P10–P90 وحزمة التدخل المحسنة.'),
    data: [L('Backtested monthly model', 'نموذج شهري مختبر'), L('Hourly queue model', 'نموذج طوابير ساعي')],
    powers: { route: '/predict', label: L('Predictive Center', 'مركز التنبؤ') },
    status: 'inBuild',
  },
  {
    id: 'rag', lane: 'ai', y: 446, icon: 'book', product: 'Cloudera AI', tag: 'RAG',
    name: L('Knowledge retrieval (RAG)', 'استرجاع المعرفة (RAG)'),
    role: L('Procedures and official publications, cited in answers.', 'الإجراءات والمنشورات الرسمية، مع الاستشهاد في الإجابات.'),
    inSolution: L('Hajj coordination procedures and GACA’s published figures.', 'إجراءات تنسيق الحج والأرقام المنشورة من الهيئة.'),
    data: [L('Synthetic procedures + public sources', 'إجراءات مصطنعة + مصادر عامة')],
    status: 'inBuild',
  },
  {
    id: 'expert', lane: 'experience', y: 166, icon: 'message', product: 'Digital Experts', tag: 'Application',
    name: L('Digital Experts', 'الخبراء الرقميون'),
    role: L('Six bilingual experts for executives.', 'ستة خبراء ثنائيي اللغة للتنفيذيين.'),
    inSolution: L('Faisal, Noura, Omar, Sarah, Khalid and Reem.', 'فيصل ونورة وعمر وسارة وخالد وريم.'),
    data: [L('Conversation and evidence', 'المحادثة والأدلة')],
    powers: { route: '/', label: L('Digital Experts', 'الخبراء الرقميون') },
    status: 'inBuild',
  },
  {
    id: 'briefs', lane: 'experience', y: 336, icon: 'file', product: 'Simulator & briefs', tag: 'Application',
    name: L('Decision simulator and briefs', 'محاكي القرار والإحاطات'),
    role: L('Scenarios, action plans and approvals.', 'السيناريوهات وخطط العمل والاعتمادات.'),
    inSolution: L('Operation Seamless Hajj action plan, sent to each owner for approval.', 'خطة عملية حج بلا عوائق، مرسلة لكل جهة للاعتماد.'),
    data: [L('Plans and approvals', 'الخطط والاعتمادات')],
    powers: { route: '/simulator', label: L('Decision Simulator', 'محاكي القرار') },
    status: 'inBuild',
  },
  {
    id: 'sdx', lane: 'sdx', y: SDX_Y, icon: 'shield', product: 'Cloudera SDX', tag: 'Cloudera SDX',
    name: L('Shared Data Experience (SDX)', 'تجربة البيانات المشتركة (SDX)'),
    role: L('One set of security, access and lineage policies across every engine.', 'مجموعة واحدة لسياسات الأمن والوصول وتتبع الأصل عبر كل المحركات.'),
    inSolution: L('Each organisation sees only what it is entitled to; every answer is traceable.', 'ترى كل جهة ما يحق لها فقط؛ وكل إجابة قابلة للتتبع.'),
    data: [L('Policies and lineage', 'السياسات وتتبع الأصل')],
    status: 'reference',
  },
]

const SOURCE_IDS = ['airports', 'matarat', 'sar', 'motls', 'sal', 'gaca']

export const FLOWS: ArchFlow[] = [
  ...SOURCE_IDS.map<ArchFlow>((id) => ({ id: `${id}-nifi`, source: id, target: 'nifi', kind: id === 'airports' || id === 'sar' ? 'telemetry' : 'batch' })),
  { id: 'nifi-kafka', source: 'nifi', target: 'kafka', kind: 'telemetry' },
  { id: 'nifi-cde', source: 'nifi', target: 'cde', kind: 'batch' },
  { id: 'kafka-flink', source: 'kafka', target: 'flink', kind: 'telemetry' },
  { id: 'kafka-iceberg', source: 'kafka', target: 'iceberg', kind: 'telemetry' },
  { id: 'flink-iceberg', source: 'flink', target: 'iceberg', kind: 'event' },
  { id: 'cde-iceberg', source: 'cde', target: 'iceberg', kind: 'batch' },
  { id: 'iceberg-cdw', source: 'iceberg', target: 'cdw', kind: 'batch' },
  { id: 'flink-agents', source: 'flink', target: 'agents', kind: 'event' },
  { id: 'cdw-agents', source: 'cdw', target: 'agents', kind: 'batch' },
  { id: 'iceberg-models', source: 'iceberg', target: 'models', kind: 'batch' },
  { id: 'models-agents', source: 'models', target: 'agents', kind: 'ai' },
  { id: 'rag-agents', source: 'rag', target: 'agents', kind: 'ai' },
  { id: 'agents-inference', source: 'agents', target: 'inference', kind: 'ai', bidirectional: true },
  { id: 'agents-expert', source: 'agents', target: 'expert', kind: 'ai', bidirectional: true },
  { id: 'agents-briefs', source: 'agents', target: 'briefs', kind: 'ai' },
  { id: 'sdx-nifi', source: 'sdx', target: 'nifi', kind: 'governance' },
  { id: 'sdx-cdw', source: 'sdx', target: 'cdw', kind: 'governance' },
  { id: 'sdx-rag', source: 'sdx', target: 'rag', kind: 'governance' },
]

export const FLOW_COLOR: Record<FlowKind, string> = {
  telemetry: 'var(--color-se-blue)',
  event: '#E08A00',
  batch: '#6B7FA8',
  ai: '#1FBC8E',
  governance: 'var(--color-se-navy)',
}

export const FLOW_LABEL: Record<FlowKind, Bilingual> = {
  telemetry: L('Operational stream', 'التدفق التشغيلي'),
  event: L('Events & alerts', 'الأحداث والتنبيهات'),
  batch: L('Curated & reference data', 'بيانات مجهزة ومرجعية'),
  ai: L('AI requests & answers', 'طلبات الذكاء الاصطناعي وإجاباته'),
  governance: L('Policy & lineage', 'السياسات وتتبع الأصل'),
}

export const STATUS_LABEL: Record<BuildStatus, Bilingual> = {
  target: L('Provider system (integration)', 'نظام جهة مزودة (تكامل)'),
  reference: L('Existing Cloudera lakehouse', 'مستودع كلاوديرا القائم'),
  inBuild: L('Proposed capability · running in this demo', 'قدرة مقترحة · تعمل في هذا العرض'),
}

export const DEPLOYMENT: Record<Deployment, { title: Bilingual; lanes: Record<LaneId, 'private' | 'public' | 'site'>; note: Bilingual }> = {
  private: {
    title: L('In-Kingdom private cloud', 'سحابة خاصة داخل المملكة'),
    lanes: { sources: 'site', dataflow: 'private', streaming: 'private', lakehouse: 'private', ai: 'private', experience: 'private' },
    note: L('Every engine, including the language model, runs on Cloudera private cloud in GACA’s own data centres. No data leaves the Kingdom.', 'تعمل جميع المحركات، بما فيها النموذج اللغوي، على سحابة Cloudera الخاصة في مراكز بيانات الهيئة. لا تغادر البيانات المملكة.'),
  },
  public: {
    title: L('In-Kingdom public cloud region', 'منطقة سحابة عامة داخل المملكة'),
    lanes: { sources: 'site', dataflow: 'public', streaming: 'public', lakehouse: 'public', ai: 'public', experience: 'public' },
    note: L('The same stack on a public cloud region located in the Kingdom, with identical SDX policies.', 'المنظومة نفسها على منطقة سحابة عامة داخل المملكة، بسياسات SDX مطابقة.'),
  },
  hybrid: {
    title: L('Hybrid, one control plane', 'هجين بلوحة تحكم واحدة'),
    lanes: { sources: 'site', dataflow: 'private', streaming: 'private', lakehouse: 'private', ai: 'public', experience: 'public' },
    note: L('Operational data stays on private cloud; elastic AI and analytics capacity bursts to an in-Kingdom cloud region under the same policies and lineage.', 'تبقى البيانات التشغيلية على السحابة الخاصة؛ وتتوسع قدرة الذكاء الاصطناعي والتحليلات إلى منطقة سحابية داخل المملكة بالسياسات وتتبع الأصل نفسيهما.'),
  },
}

export const VALUES: { title: Bilingual; body: Bilingual; route: string }[] = [
  { title: L('Build on the lakehouse GACA already runs', 'البناء على المستودع القائم لدى الهيئة'), body: L('DataFlow, Spark, Iceberg, the warehouse and SDX stay as they are; the AI layer reads the same governed tables.', 'يبقى تدفق البيانات وSpark وIceberg والمستودع وSDX كما هي؛ وتقرأ طبقة الذكاء الجداول المحكومة نفسها.'), route: '/ecosystem' },
  { title: L('Prediction across organisations', 'تنبؤ عبر الجهات'), body: L('Joined provider data shows the Jeddah risk days before any single dashboard.', 'تُظهر بيانات الجهات المجتمعة خطر جدة قبل أي لوحة منفردة بأيام.'), route: '/predict' },
  { title: L('AI grounded in governed data', 'ذكاء اصطناعي مُسند إلى بيانات محكومة'), body: L('Agents answer only from audited tool results; recommendations go to people for approval.', 'يجيب الوكلاء من نتائج أدوات مدققة فقط؛ وتذهب التوصيات للبشر للاعتماد.'), route: '/simulator' },
  { title: L('Standalone or enterprise-connected', 'مستقل أو متصل بالمؤسسة'), body: L('This demo runs standalone on synthetic data; connected, the same tools query the GACA lakehouse.', 'يعمل هذا العرض مستقلاً على بيانات مصطنعة؛ وعند الاتصال تستعلم الأدوات نفسها مستودع الهيئة.'), route: '/briefs' },
]

export function laneX(index: number, rtl: boolean) {
  const i = rtl ? LANES.length - 1 - index : index
  return i * (LANE_W + LANE_GAP)
}

export const TOTAL_W = LANES.length * LANE_W + (LANES.length - 1) * LANE_GAP
