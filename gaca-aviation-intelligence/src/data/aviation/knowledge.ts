import type { Bilingual } from '../../domain/types'
import { PUBLISHED } from './master'

/**
 * Knowledge base for retrieval-augmented answers. Documents marked `synthetic` were written for this demonstration
 * and are not GACA documents; `official` entries point to public sources and quote only their published targets.
 */

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export interface KbDoc {
  id: string
  kind: 'synthetic' | 'official'
  category: Bilingual
  title: Bilingual
  owner: string
  url?: string
  passages: { id: string; text: Bilingual; tags: string[] }[]
}

export const KB: KbDoc[] = [
  {
    id: 'KB-HAJJ-COORD',
    kind: 'synthetic',
    category: L('Hajj preparedness', 'الاستعداد للحج'),
    title: L('National Hajj air operations coordination procedure', 'إجراء التنسيق الوطني للعمليات الجوية في الحج'),
    owner: 'GACA',
    passages: [
      { id: 'P1', tags: ['hajj', 'escalation', 'threshold', 'coordination', 'jeddah', 'cell'], text: L('When forecast utilisation at a Hajj gateway exceeds 105% of declared capacity within 72 hours, GACA convenes the National Hajj Air Operations Cell with the airport operator, Matarat, SAR, SAL and MoTLS within 12 hours.', 'عند تجاوز الإشغال المتوقع في أحد منافذ الحج 105% من الطاقة المعلنة خلال 72 ساعة، تدعو الهيئة خلية العمليات الجوية الوطنية للحج بحضور مشغل المطار ومطارات وسار وسال ووزارة النقل خلال 12 ساعة.') },
      { id: 'P2', tags: ['approval', 'human', 'actions', 'governance'], text: L('Operational measures proposed by analytical tools are recommendations. Each measure is approved by its accountable entity before execution; GACA records the decision and its owner.', 'الإجراءات التشغيلية التي تقترحها الأدوات التحليلية توصيات. تعتمد كل جهة مسؤولة إجراءها قبل التنفيذ، وتسجل الهيئة القرار ومالكه.') },
      { id: 'P3', tags: ['redistribution', 'madinah', 'taif', 'yanbu', 'carriers'], text: L('Redistribution of pilgrim flights between gateways requires the carrier’s agreement and confirmed spare capacity at the receiving airport, including onward transport to Makkah.', 'تتطلب إعادة توزيع رحلات الحجاج بين المنافذ موافقة الناقل وتأكيد الطاقة الفائضة في المطار المستقبل بما في ذلك النقل إلى مكة.') },
    ],
  },
  {
    id: 'KB-MAINT-PEAK',
    kind: 'synthetic',
    category: L('Airport operations', 'عمليات المطارات'),
    title: L('Maintenance scheduling during peak seasons', 'جدولة الصيانة خلال مواسم الذروة'),
    owner: 'Matarat',
    passages: [
      { id: 'P1', tags: ['maintenance', 'defer', 'peak', 'e-gate', 'baggage', 'matarat'], text: L('Non-safety-critical works that reduce passenger processing capacity should not be scheduled inside the Hajj arrival or departure peaks. Where scheduled, they may be deferred on Matarat approval with a recorded asset-risk assessment.', 'لا ينبغي جدولة الأعمال غير الحرجة للسلامة التي تخفض طاقة معالجة المسافرين داخل ذروة وصول أو مغادرة الحجاج. وإن جُدولت يجوز تأجيلها بموافقة مطارات مع تقييم موثق لمخاطر الأصول.') },
      { id: 'P2', tags: ['safety', 'apron', 'cannot defer'], text: L('Safety-critical works (runways, aprons, fire systems) are never deferred for capacity reasons.', 'لا تؤجل الأعمال الحرجة للسلامة (المدارج والمواقف وأنظمة الحريق) لأسباب تتعلق بالطاقة.') },
    ],
  },
  {
    id: 'KB-RAIL-CAP',
    kind: 'synthetic',
    category: L('Railway capacity planning', 'تخطيط طاقة السكك الحديدية'),
    title: L('Haramain seasonal capacity plan', 'خطة الطاقة الموسمية لقطار الحرمين'),
    owner: 'SAR',
    passages: [
      { id: 'P1', tags: ['rail', 'haramain', 'extra services', 'rolling stock', '48 hours', 'sar'], text: L('Additional Haramain services can be added with 48 hours’ notice, limited by available train sets and crews to roughly a quarter above the seasonal timetable.', 'يمكن إضافة رحلات لقطار الحرمين بإشعار 48 ساعة، وتحد القطارات والأطقم المتاحة الزيادة بنحو الربع فوق الجدول الموسمي.') },
      { id: 'P2', tags: ['airport station', 'kaia', 'seats', 'allocation'], text: L('Seat inventory at the King Abdulaziz Airport station is allocated per service; unsold intermediate seats can be released to airport boarding six hours before departure.', 'يخصص مخزون المقاعد في محطة مطار الملك عبدالعزيز لكل رحلة؛ ويمكن إتاحة المقاعد الوسيطة غير المباعة للركوب من المطار قبل ست ساعات من الانطلاق.') },
    ],
  },
  {
    id: 'KB-CARGO-SHARED',
    kind: 'synthetic',
    category: L('Cargo handling', 'مناولة الشحن'),
    title: L('Shared ground-handling resources at Jeddah', 'موارد المناولة الأرضية المشتركة في جدة'),
    owner: 'SAL',
    passages: [
      { id: 'P1', tags: ['cargo', 'gse', 'shared', 'baggage', 'night shift', 'sal'], text: L('Tugs, dollies and loaders are pooled between passenger baggage and cargo. During Hajj peaks, non-urgent cargo may move to the 00:00–06:00 shift; perishables, pharmaceuticals and Zamzam water stay on day shifts.', 'تشترك القاطرات والعربات والرافعات بين أمتعة المسافرين والشحن. في ذروة الحج يجوز نقل الشحن غير العاجل إلى نوبة 00:00–06:00، وتبقى المواد سريعة التلف والأدوية وماء زمزم في النوبات النهارية.') },
    ],
  },
  {
    id: 'KB-BUS-PLAN',
    kind: 'synthetic',
    category: L('Ground transport', 'النقل البري'),
    title: L('Hajj bus dispatch and surge plan', 'خطة تشغيل حافلات الحج وزيادتها'),
    owner: 'MoTLS',
    passages: [
      { id: 'P1', tags: ['bus', 'surge', 'drivers', 'fleet', 'motls', 'ground'], text: L('Bus surge capacity is limited by licensed drivers rather than vehicles. Up to about 1,200 additional daily departures from Jeddah airport can be activated with 24 hours’ notice.', 'تحد السائقون المرخصون طاقة زيادة الحافلات أكثر من المركبات. ويمكن تفعيل نحو 1,200 رحلة يومية إضافية من مطار جدة بإشعار 24 ساعة.') },
    ],
  },
  {
    id: 'KB-PROCESSING',
    kind: 'synthetic',
    category: L('Passenger experience standards', 'معايير تجربة المسافر'),
    title: L('Passenger processing planning thresholds', 'حدود التخطيط لمعالجة المسافرين'),
    owner: 'GACA',
    passages: [
      { id: 'P1', tags: ['wait', 'threshold', '60 minutes', 'processing', 'standard'], text: L('For planning, arrival processing waits above 60 minutes and onward-transport waits above 60 minutes are treated as service failures that require a mitigation plan.', 'لأغراض التخطيط، يعد انتظار المعالجة عند الوصول فوق 60 دقيقة وانتظار النقل اللاحق فوق 60 دقيقة إخفاقاً في الخدمة يستوجب خطة معالجة.') },
    ],
  },
  {
    id: 'KB-PAX-RIGHTS',
    kind: 'synthetic',
    category: L('Passenger rights', 'حقوق المسافرين'),
    title: L('Passenger rights monitoring guide', 'دليل متابعة حقوق المسافرين'),
    owner: 'GACA',
    passages: [
      { id: 'P1', tags: ['compensation', 'delay', 'cancellation', 'rights', 'complaints', 'regulatory'], text: L('Monitoring compares compensation paid with eligible delay and cancellation cases. Analytical findings prioritise reviews; determinations are made only by authorised GACA staff under the applicable regulations.', 'تقارن المتابعة التعويضات المدفوعة بحالات التأخير والإلغاء المستحقة. وتحدد النتائج التحليلية أولويات المراجعة؛ ولا تصدر القرارات إلا من موظفي الهيئة المخولين وفق الأنظمة المعمول بها.') },
    ],
  },
  {
    id: 'KB-CAPEX-PRIORITY',
    kind: 'synthetic',
    category: L('Infrastructure development', 'تطوير البنية التحتية'),
    title: L('Capacity investment prioritisation framework', 'إطار تحديد أولويات الاستثمار في الطاقة'),
    owner: 'GACA / Matarat',
    passages: [
      { id: 'P1', tags: ['investment', 'priority', 'capacity', 'vision 2030', 'projects'], text: L('Projects are prioritised by passengers unlocked per riyal by 2030, the year the airport breaches design capacity, and strategic value for tourism and connectivity.', 'ترتب المشاريع حسب عدد المسافرين المستوعبين لكل ريال بحلول 2030، وسنة تجاوز المطار طاقته التصميمية، والقيمة الاستراتيجية للسياحة والربط.') },
    ],
  },
  {
    id: 'KB-RESILIENCE',
    kind: 'synthetic',
    category: L('Contingency plans', 'خطط الطوارئ'),
    title: L('National aviation disruption playbook', 'دليل التعامل الوطني مع اضطرابات الطيران'),
    owner: 'GACA',
    passages: [
      { id: 'P1', tags: ['weather', 'dust', 'diversion', 'contingency', 'resilience'], text: L('During severe weather the network diverts to the nearest airport with stand and processing headroom; receiving airports are alerted with expected passenger numbers and onward transport is pre-positioned.', 'خلال الأحوال الجوية الشديدة تُحول الرحلات إلى أقرب مطار لديه مواقف وطاقة معالجة فائضة؛ ويُنبه المطار المستقبل بأعداد المسافرين المتوقعة ويُجهز النقل اللاحق مسبقاً.') },
    ],
  },
  ...PUBLISHED.sources.map<KbDoc>((s) => ({
    id: s.id,
    kind: 'official',
    category: L('Aviation strategy', 'استراتيجية الطيران'),
    title: s.title,
    owner: 'GACA (public website)',
    url: s.url,
    passages: [
      {
        id: 'P1',
        tags: ['vision 2030', 'target', '330', '250', '4.5', 'strategy', 'passengers', 'cargo', 'destinations'],
        text: L(
          `Published targets for 2030: ${PUBLISHED.targets2030.passengersM} million passengers a year, more than ${PUBLISHED.targets2030.destinations} destinations and ${PUBLISHED.targets2030.cargoMt} million tonnes of air cargo. 2025 results: ${PUBLISHED.results2025.passengersM} million passengers, ${PUBLISHED.results2025.intlDestinations} international destinations, ${PUBLISHED.results2025.cargoMt} million tonnes of cargo.`,
          `المستهدفات المنشورة لعام 2030: ${PUBLISHED.targets2030.passengersM} مليون مسافر سنوياً، وأكثر من ${PUBLISHED.targets2030.destinations} وجهة، و${PUBLISHED.targets2030.cargoMt} مليون طن من الشحن الجوي. نتائج 2025: ${PUBLISHED.results2025.passengersM} مليون مسافر، و${PUBLISHED.results2025.intlDestinations} وجهة دولية، و${PUBLISHED.results2025.cargoMt} مليون طن من الشحن.`,
        ),
      },
    ],
  })),
]

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}.\s]/gu, ' ')

/** Lightweight retrieval: tag matches weigh most, then word overlap with the passage text in either language. */
export function retrieve(query: string, k = 3) {
  const q = norm(query)
  const words = new Set(q.split(/\s+/).filter((w) => w.length > 2))
  const scored = KB.flatMap((d) =>
    d.passages.map((p) => {
      const tagHits = p.tags.filter((t) => q.includes(t)).length
      const text = norm(`${p.text.en} ${p.text.ar}`)
      let overlap = 0
      for (const w of words) if (text.includes(w)) overlap++
      return { doc: d, passage: p, score: tagHits * 3 + overlap }
    }),
  )
  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, k)
    .map((s) => ({ ref: `${s.doc.id}#${s.passage.id}`, doc: s.doc, passage: s.passage, score: s.score }))
}

export const kbRef = (ref: string) => {
  const [docId, pId] = ref.split('#')
  const doc = KB.find((d) => d.id === docId)
  return doc ? { doc, passage: doc.passages.find((p) => p.id === pId) ?? doc.passages[0] } : undefined
}
