import { AIRPORTS, PROJECTS } from '../data/aviation/master'
import type { ExpertTurnMemory, Intent } from './expert'

/**
 * Question understanding for English and Arabic (including Gulf dialect): normalisation, intent rules, and slot
 * parsing (airports, percentages, projects). Rules are ordered from the most specific to the most general.
 */

export function fold(q: string) {
  return q
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/٪/g, '%')
    .replace(/(^|\s)(وش|ايش)(?=\s|$)/g, '$1ما')
    .replace(/(^|\s)ليش(?=\s|$|[؟?])/g, '$1لماذا')
    .replace(/(^|\s)الحين(?=\s|$|[؟?])/g, '$1الان')
    .replace(/\s+/g, ' ')
    .trim()
}

const has = (s: string, re: RegExp) => re.test(s)

const RAIL = /\b(rail|railway|train|trains|haramain|sar)\b|قطار|القطار|قطارات|الحرمين|(^|\s)سار($|\s|[؟?.,،])|السكك/
const CARGO = /\b(cargo|freight|sal|logistics|tonnes?|tons?)\b|شحن|الشحن|(^|\s)سال($|\s|[؟?.,،])|لوجست|البضائع/
const INCREASE = /\b(increas\w*|add\w*|more|extra|rais\w*|boost\w*|expand\w*|grow\w*)\b|زياد|زاد|رفع|اضاف|توسيع|نمو/
const PERCENT = /(\d+(?:\.\d+)?)\s*(%|percent|بالمئه|بالمائه|في المئه|في المائه)/

export function parsePercent(q: string): number | undefined {
  const m = fold(q).match(PERCENT)
  return m ? Number(m[1]) : undefined
}

const AIRPORT_WORDS: [string, RegExp][] = [
  ['JED', /\b(jeddah|jedda|jed|king abdulaziz|kaia)\b|جده|جدة/],
  ['RUH', /\b(riyadh|ruh|king khalid|kkia)\b|الرياض/],
  ['DMM', /\b(dammam|dmm|king fahd)\b|الدمام/],
  ['MED', /\b(madinah|medina|madina)\b|المدينه|المدينة/],
  ['AHB', /\b(abha|ahb)\b|ابها/],
  ['TIF', /\btaif\b|الطايف|الطائف/],
  ['YNB', /\b(yanbu|ynb)\b|ينبع/],
  ['TUU', /\b(tabuk|tuu)\b|تبوك/],
  ['ELQ', /\b(qassim|buraydah)\b|القصيم/],
  ['GIZ', /\b(jazan|jizan|giz)\b|جازان|جيزان/],
  ['HAS', /\bhail\b|حايل|حائل/],
  ['HOF', /\b(ahsa|hofuf|hof)\b|الاحساء/],
  ['ULH', /\b(alula|al-ula|al ula)\b|العلا/],
  ['EAM', /\b(najran|eam)\b|نجران/],
  ['RSI', /\b(red sea international|rsi)\b|البحر الاحمر/],
  ['NUM', /\bneom\b|نيوم/],
]

/** Airports named in the question, in order of mention. */
export function parseAirports(q: string): string[] {
  const s = fold(q)
  const hits = AIRPORT_WORDS.map(([id, re]) => ({ id, i: s.search(re) })).filter((x) => x.i >= 0)
  for (const a of AIRPORTS) {
    if (hits.some((h) => h.id === a.id)) continue
    const byName = [fold(a.name.en), fold(a.name.ar), fold(a.city.en), fold(a.city.ar)].map((n) => (n.length >= 4 ? s.indexOf(n) : -1)).find((i) => i >= 0)
    if (byName !== undefined) hits.push({ id: a.id, i: byName })
  }
  for (const a of AIRPORTS) {
    const i = q.search(new RegExp(`\\b${a.id}\\b`))
    if (i >= 0 && !hits.some((h) => h.id === a.id)) hits.push({ id: a.id, i })
  }
  return hits.sort((a, b) => a.i - b.i).map((h) => h.id)
}

const PROJECT_WORDS: [string, RegExp][] = [
  ['PRJ-KSIA-1', /king salman|ksia|مطار الملك سلمان/],
  ['PRJ-JED-T1', /terminal 1|t1\b|الصاله 1|الصاله الاولي/],
  ['PRJ-AHB-NT', /abha|ابها/],
  ['PRJ-TIF-NEW', /taif|الطايف|الطائف/],
  ['PRJ-MED-EXP', /madinah|medina|المدينه/],
  ['PRJ-DMM-EXP', /dammam|الدمام/],
]
export function parseProject(q: string): string | undefined {
  const s = fold(q)
  return PROJECT_WORDS.find(([, re]) => re.test(s))?.[0] ?? (/(accelerat|تسريع)/.test(s) ? PROJECTS[0].id : undefined)
}

/** Split "X and also Y?" questions into parts; only when both halves look like questions. */
export function splitParts(q: string): string[] {
  const parts = q
    .split(/\?\s+|؟\s*|\s+(?:and also|and then|then|ثم|وايضا|وكذلك)\s+/i)
    .map((x) => x.trim())
    .filter((x) => x.length > 8)
  return parts.length > 1 ? parts : [q]
}

export function classify(question: string, previous?: ExpertTurnMemory): Intent {
  const s = fold(question)
  if (!s) return 'unknown'
  const airports = parseAirports(question)
  const pctv = parsePercent(question)
  const cargo = has(s, CARGO)
  const rail = has(s, RAIL)

  if (/^(why|why\?|and why|لماذا|ولماذا|ليه)\??$/.test(s)) return previous ? 'why' : 'unknown'
  if (has(s, /real data|synthetic|is (this|the|your) data|what data|which data|fake|بيانات حقيقيه|بيانات حقيقية|مصطنعه|مصطنعة|ما البيانات|اي بيانات|البيانات حقيقيه|البيانات حقيقية/)) return 'data_source'
  if (has(s, /\b(cloudera|architecture|lakehouse|iceberg|data platform|how (does|do) (this|it|you) work|where does (the|your) data come|data sources?)\b|كلاوديرا|البنيه التقنيه|البنية التقنية|مصادر البيانات|كيف تعمل|المنصه|المنصة/)) return 'architecture'
  if (has(s, /\b(board|board-level)\b|executive report|report summari|تقرير تنفيذي|تقريرا تنفيذيا|مجلس الاداره|مجلس الادارة|مجلس الإدارة/)) return 'board_report'
  if (has(s, /\bcompare\b|\bversus\b|\bvs\.?\b|airport-only|airport only|قارن|مقارنه بين|مقارنة بين/) && has(s, /interven|respons|option|scenario|تدخل|استجابه|استجابة|سيناريو|خيار/)) return 'compare_interventions'
  if (has(s, /action plan|national plan|coordinated (national )?(plan|action)|responsible stakeholders|خطه عمل|خطة عمل|خطه تنفيذيه|خطة تنفيذية|خطه وطنيه|خطة وطنية|الجهات المعنيه|الجهات المعنية/)) return 'action_plan'
  if (has(s, /cost of (the )?plan|plan cost|how much (will|does|would) (it|the plan)|who (needs to|must|should|has to) approve|approv|كم تكلف|تكلفه الخطه|تكلفة الخطة|من يعتمد|من يوافق|يعتمد الخطه|يعتمد الخطة|اعتماد/)) return 'action_plan'
  if (has(s, /\bwhen\b.*\b(breach|exceed|run out|overflow|hit capacity)|how (soon|long until)|متي.*(تتجاوز|تنفد|يتجاوز)|كم ساعه|كم ساعة/) && !has(s, /2030|year|سنه|سنة|عام/)) return 'hajj_risks'
  if (has(s, /what if|what happens if|ماذا لو|ماذا يحدث (اذا|لو)/) && (has(s, /demand|passengers|pilgrims|الطلب|المسافرين|الحجاج/) || has(s, /\b(bus|buses)\b|حافل/)) && !cargo && !rail) return 'what_if'
  if (has(s, /\b(add|more|extra)\b.*\b(bus|buses)\b|\d+\s*(bus|buses)|حافلات اضافيه|حافلات إضافية|اضافه.*حافل/)) return 'what_if'
  if (has(s, /delay|delayed|late|on.?time|otp|punctual|cancel|تاخير|تأخير|متاخر|التاخيرات|التأخيرات|الغاء|الغاءات|الالتزام بالمواعيد/) && !airports.length && !has(s, /hajj|الحج|why|لماذا/)) return 'delays_today'
  if (has(s, /\bwhy\b.*\bjeddah\b|\bjeddah\b.*\bover\b.*\briyadh\b|prioriti[sz]e jeddah|jeddah (rather|instead)|لماذا.*(جده|جدة)|(جده|جدة).*مقارنه|(جده|جدة).*مقارنة|اولويه لمطار (جده|جدة)/)) return 'why_jeddah'
  if (has(s, /best (combination|package|mix|set)|optimi[sz]|feasible interventions?|what (can|should) we do|how (can|do) we prevent|prevent this|mitigat|افضل (مزيج|حزمه|حزمة|توليفه|توليفة)|ماذا (يمكن|يجب) ان (نفعل|نعمل)|كيف نمنع|نتفادي|نتجنب/)) return 'best_combo'
  if (cargo && (pctv !== undefined || has(s, /what if|ماذا لو/)) && has(s, INCREASE)) return 'cargo_scenario'
  if (rail && (has(s, INCREASE) || pctv !== undefined) && !has(s, /relation|correlat|علاقه|علاقة/)) return 'rail_scenario'
  if (has(s, /(do not|don't|dont|without|no) interven|do nothing|if we wait|اذا لم نتدخل|إذا لم نتدخل|دون تدخل|بدون تدخل|لم نفعل شيئا/)) return 'no_intervention'
  if (cargo && has(s, /target|on track|4\.5|growth|grow|accelerat|hub|bottleneck|investment|مستهدف|المسار|نمو|تسريع|محور|اختناق|اختناقات/)) return 'cargo_growth'
  if (cargo) return 'cargo_impact'
  if (has(s, /accelerat|delay(ing)? (the )?(project|programme|program|expansion)|king salman|ksia|تسريع|تاخير المشروع|تأخير المشروع|مطار الملك سلمان/)) return 'accelerate_project'
  if (has(s, /invest|capex|funding|استثمار|الاستثمار|استثمارات|تمويل/)) return 'invest_priority'
  if (has(s, /capacity limit|reach (their |its )?(planned |design )?capacity|run out of capacity|capacity first|exceed (their |its )?capacity|حدود طاقت|تصل الي حدود|تصل إلى حدود|طاقتها الاستيعابيه|طاقتها الاستيعابية/)) return 'capacity_limits'
  if (has(s, /on track|330|vision 2030|2030 (target|objective|goal)|strategy objective|aviation strategy|رؤيه|رؤية|المستهدفات|المسار الصحيح|استراتيجيه الطيران|استراتيجية الطيران/)) return 'vision_track'
  if (has(s, /destination|markets?\b|connectivity|new routes?|route network|الوجهات|الاسواق|الأسواق|الربط|وجهات/)) return 'connectivity'
  if (rail || has(s, /\b(bus|buses|ground transport|onward)\b|الحافلات|النقل البري|النقل اللاحق/)) return has(s, /experience|satisf|journey|رحله المسافر|رحلة المسافر|تجربه|تجربة|رضا/) ? 'passenger_experience' : 'rail_relation'
  if (has(s, /experience|satisf|complain|journey|sentiment|تجربه|تجربة|رضا|شكاوي|شكاوى|رحله المسافر|رحلة المسافر/)) return 'passenger_experience'
  if (has(s, /readiness|maintenance|matarat|works?\b.*(gate|belt)|جاهزيه|جاهزية|الصيانه|الصيانة|مطارات القابضه|مطارات القابضة/)) return 'readiness'
  if (has(s, /regulat|complian|inspection|passenger rights|compensation|operators?\b|carriers?\b|التفتيش|الامتثال|حقوق المسافر|التعويض|المشغلين|الناقلين/)) return 'regulatory'
  if (has(s, /weather|dust|storm|sandstorm|disruption|contingency|resilien|closure|diver|الطقس|غبار|عاصفه|عاصفة|اضطراب|الطوارئ|اغلاق|إغلاق/)) return 'resilience'
  if (has(s, /hajj|pilgrim|الحج|الحجاج/) && has(s, /risk|expect|challenge|threat|happen|مخاطر|المخاطر|تحديات|متوقع|المتوقعه|المتوقعة/)) return 'hajj_risks'
  if (has(s, /accura|\bmodel\b|mape|backtest|how (do you|does it) (predict|forecast)|confidence|دقه|دقة|النموذج|موثوقيه|موثوقية/)) return 'explain_model'
  if (has(s, /forecast|predict|coming days|next (week|days|7 days)|tomorrow|outlook|توقع|تنبا|الايام القادمه|الأيام القادمة|الاسبوع القادم|غدا/)) return 'forecast'
  if (has(s, /attention|priorit|focus|concern|worr|urgent|immediate|hotspot|انتباه|اولويه|أولوية|اهتمام|بماذا يجب|قلق|عاجل|الفوري/)) return 'attention'
  if (has(s, /brief|briefing|summary|overview|situation|today|performance|ملخص|ملخصا|احاطه|إحاطة|اليوم|الوضع|اداء قطاع|أداء قطاع|نظره عامه/)) return 'briefing_today'
  if (has(s, /hajj|pilgrim|الحج|الحجاج/)) return 'hajj_risks'
  if (airports.length >= 2) return 'why_jeddah'
  if (airports.length === 1) return 'airport_status'
  if (has(s, /policy|procedure|guideline|threshold|rule|standard|سياسه|سياسة|اجراء|إجراء|دليل|معيار/)) return 'knowledge'
  if (has(s, /\b(why)\b|لماذا/) && previous) return 'why'
  if (has(s, /ticket|fare|book a flight|visa|salary|stock price|weather tomorrow|سعر التذكره|تأشيره|تاشيره|راتب/)) return 'limit'
  return 'unknown'
}
