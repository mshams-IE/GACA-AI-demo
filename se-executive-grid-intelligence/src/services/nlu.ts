import { SNAPSHOT } from '../data/snapshot'
import type { FacilityCategory } from '../domain/types'
import { HOUR, MINUTE, startOfRiyadhDay } from '../domain/time'

/** Measures a question can ask about. */
export type Metric = 'loading' | 'top_oil' | 'customers' | 'unserved' | 'health' | 'reserve' | 'incidents' | 'feeders'
export type Grouping = 'substation' | 'region' | 'transformer' | 'feeder' | 'facility' | 'incident'

export interface Slots {
  /** Normalised text after dialect and spelling fixes. */
  text: string
  substationIds: string[]
  /** Several substations matched a partial name such as "Jeddah". */
  ambiguousSubstations: string[]
  transformerIds: string[]
  /** A transformer letter ("transformer B") whose substation comes from context. */
  transformerLetter?: string
  feederIds: string[]
  regionIds: string[]
  facilityIds: string[]
  facilityCategory?: FacilityCategory
  metric?: Metric
  grouping?: Grouping
  rank?: { dir: 'desc' | 'asc'; n: number; explicitN: boolean }
  compare: boolean
  count: boolean
  trend: boolean
  /** A point in time asked about, on the operating day. */
  atMs?: number
  /** Start of a look-back window ("last 3 hours"). */
  sinceMs?: number
  sinceEvent: boolean
  budgetSarM?: number
  demandPct?: number
  outOfScope?: OutOfScope
}

export type OutOfScope = 'crews' | 'weather' | 'billing' | 'forecast' | 'reliability_index' | 'unrelated'

/** Arabic letters folded so spelling variants compare equal; Arabic-Indic digits become Latin. */
export function fold(q: string) {
  return q
    .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)))
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/؟/g, '?')
    .replace(/،/g, ',')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Gulf and Najdi colloquial forms mapped to the Modern Standard words the rules use. */
const DIALECT: [RegExp, string][] = [
  [/(^|\s)ليش(?=\s|$|\?)/g, '$1لماذا'],
  [/(^|\s)ليه(?=\s|$|\?)/g, '$1لماذا'],
  [/(^|\s)(وش|ايش|شو|اش)(?=\s|$)/g, '$1ما'],
  [/(^|\s)شلون(?=\s|$)/g, '$1كيف'],
  [/(^|\s)وين(?=\s|$)/g, '$1اين'],
  [/(^|\s)(الحين|هالحين|ذحين|دحين)(?=\s|$|\?)/g, '$1الان'],
  [/(^|\s)(ابي|ابغي|ابغى|ودي)(?=\s|$)/g, '$1اريد'],
  [/(^|\s)(فيه|في)\s+(مشكله|خطر)/g, '$1هل يوجد $3'],
  [/(^|\s)(هالمحطه|ذي المحطه|هذي المحطه)(?=\s|$)/g, '$1هذه المحطه'],
  [/(^|\s)(هذي|هاذي)(?=\s|$)/g, '$1هذه'],
  [/(^|\s)(متى بترجع|متى ترجع|متى يرجع)(?=\s|$)/g, '$1متي تعود'],
  [/(^|\s)الكهربا(?=\s|$)/g, '$1الكهرباء'],
  [/(^|\s)قاطعه(?=\s|$)/g, '$1منقطعه'],
  [/(^|\s)(كثير|واجد|مره)\s+(حار|حاره)/g, '$1حراره عاليه'],
]

export function standardise(q: string) {
  let s = fold(q)
  for (const [re, to] of DIALECT) s = s.replace(re, to)
  return fixTypos(s)
}

const VOCAB = [
  'transformer', 'transformers', 'substation', 'substations', 'feeder', 'feeders', 'hospital', 'hospitals', 'customers',
  'connections', 'loading', 'temperature', 'restoration', 'restored', 'interrupted', 'incident', 'incidents', 'region',
  'regions', 'compare', 'options', 'budget', 'demand', 'attention', 'critical', 'facility', 'facilities', 'highest',
  'lowest', 'reserve', 'capacity', 'happened', 'affected', 'recommend', 'investigate', 'trend', 'rising', 'health',
  'concerned', 'priority', 'outage', 'outages', 'executive', 'summary', 'second', 'between', 'versus',
  ...SNAPSHOT.regions.flatMap((r) => fold(r.name.en).split(/[\s-]+/)),
  ...SNAPSHOT.substations.flatMap((s) => fold(s.name.en).split(/[\s-]+/)),
].filter((w) => w.length >= 5)
const VOCAB_SET = new Set(VOCAB)

function editDistance(a: string, b: string, max: number) {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i)
  for (let i = 1; i <= a.length; i++) {
    const cur = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      best = Math.min(best, cur[j])
    }
    if (best > max) return max + 1
    prev = cur
  }
  return prev[b.length]
}

/** Corrects Latin-script words one or two edits away from the domain vocabulary. */
export function fixTypos(s: string) {
  return s.replace(/[a-z]{5,}/g, (w) => {
    if (VOCAB_SET.has(w)) return w
    const max = w.length >= 8 ? 2 : 1
    let best: string | undefined
    let bestD = max + 1
    for (const v of VOCAB) {
      const d = editDistance(w, v, max)
      if (d < bestD) {
        bestD = d
        best = v
      }
    }
    return best ?? w
  })
}

export const hasAny = (q: string, terms: string[]) => terms.some((t) => q.includes(fold(t)))
const esc = (w: string) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
/** Whole-word match; Arabic words may carry an attached و/ب/ل/ف prefix ("ومكه", "بالرياض"). */
const wordRe = (w: string) => {
  const arabic = /^[\u0600-\u06FF]/.test(w)
  const body = arabic && w.startsWith('ال') ? `(?:${esc(w)}|ل${esc(w.slice(1))})` : esc(w)
  return new RegExp(`(^|[^\\p{L}\\d])${arabic ? '(?:و|ب|ل|ف|وب|ول|وال)?' : ''}${body}($|[^\\p{L}\\d])`, 'u')
}

const REGION_ALIASES: Record<string, string[]> = {
  riyadh: ['riyadh', 'الرياض'],
  makkah: ['makkah', 'mecca', 'makkah region', 'مكه', 'منطقه مكه'],
  madinah: ['madinah', 'medina', 'المدينه', 'المدينه المنوره'],
  eastern: ['eastern province', 'eastern region', 'the east', 'الشرقيه', 'المنطقه الشرقيه'],
  qassim: ['qassim', 'al-qassim', 'القصيم'],
  hail: ['hail', 'حائل'],
  tabuk: ['tabuk', 'تبوك'],
  northern: ['northern borders', 'الحدود الشماليه'],
  jazan: ['jazan', 'jizan', 'جازان', 'جيزان'],
  najran: ['najran', 'نجران'],
  bahah: ['bahah', 'al-bahah', 'baha', 'الباحه'],
  jawf: ['jawf', 'al-jawf', 'jouf', 'الجوف'],
  asir: ['asir', 'aseer', 'عسير'],
}

const METRICS: [Metric, string[]][] = [
  ['top_oil', ['top-oil', 'top oil', 'oil temp', 'temperature', 'hottest', 'hot', 'heat', 'حراره', 'الزيت', 'سخونه', 'الاسخن']],
  ['loading', ['loading', 'loaded', 'load ', 'load?', 'utilisation', 'utilization', 'تحميل', 'الحمل', 'محمل', 'المحمله']],
  ['unserved', ['unserved', 'mw', 'megawatt', 'ميجاواط', 'غير المخدوم', 'الطاقه غير']],
  ['health', ['health', 'condition', 'healthiest', 'مؤشر الصحه', 'الصحه', 'حاله الاصول']],
  ['reserve', ['reserve', 'margin', 'spare capacity', 'احتياطي', 'الهامش', 'السعه الاحتياطيه']],
  ['customers', ['customers', 'customer', 'connections', 'people', 'homes', 'عملاء', 'العملاء', 'توصيل', 'مشتركين', 'المشتركين', 'منقطعه', 'منقطع', 'منقطعين', 'المنقطعين', 'متاثر']],
  ['incidents', ['incident', 'incidents', 'events', 'حادث', 'حوادث', 'الحوادث']],
  ['feeders', ['interrupted feeders', 'feeders out', 'مغذيات منقطعه']],
]

const GROUPINGS: [Grouping, string[]][] = [
  ['transformer', ['transformers', 'transformer', 'محولات', 'المحولات', 'محول']],
  ['feeder', ['feeders', 'feeder', 'مغذيات', 'المغذيات', 'مغذي']],
  ['facility', ['facilities', 'hospitals', 'hospital', 'منشات', 'مستشفيات', 'المستشفيات', 'مستشفي']],
  ['region', ['regions', 'region', 'province', 'areas', 'مناطق', 'المناطق', 'منطقه']],
  ['incident', ['incidents', 'حوادث', 'الحوادث']],
  ['substation', ['substations', 'substation', 'stations', 'site', 'محطات', 'المحطات', 'محطه']],
]

const FACILITY: [FacilityCategory, string[]][] = [
  ['hospital', ['hospital', 'مستشفي', 'مستشفيات']],
  ['water', ['water', 'pumping', 'مياه', 'المياه', 'ضخ']],
  ['civil_defence', ['civil defence', 'civil defense', 'fire station', 'الدفاع المدني']],
  ['clinic', ['clinic', 'عياده', 'مستوصف', 'مركز صحي']],
]

const RANK_DESC = ['top ', 'rank ', 'ranking', 'sort by', 'order by', 'رتب', 'ترتيب', 'highest', 'most ', 'worst', 'largest', 'biggest', 'hottest', 'heaviest', 'max', 'اعلي', 'اكثر', 'اكبر', 'اسوا', 'الاعلي', 'الاكثر', 'الاكبر', 'الاسوا', 'اشد']
const RANK_ASC = ['lowest', 'least', 'smallest', 'best', 'healthiest', 'coolest', 'اقل', 'الاقل', 'ادني', 'افضل', 'الافضل']
const NUM_WORDS: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, ten: 10, واحد: 1, اثنين: 2, ثلاث: 3, ثلاثه: 3, اربع: 4, اربعه: 4, خمس: 5, خمسه: 5 }

const OUT_OF_SCOPE: [OutOfScope, string[]][] = [
  ['crews', ['crew', 'crews', 'dispatch', 'technician', 'work order', 'truck', 'team on site', 'الفرق', 'فريق ميداني', 'فني', 'امر عمل', 'اوامر العمل', 'ارسال فريق', 'ارسل فريق', 'فريق صيانه', 'فرق الصيانه', 'طاقم']],
  ['billing', ['bill', 'billing', 'tariff', 'invoice', 'refund', 'compensation', 'فاتوره', 'الفواتير', 'تعرفه', 'تعويض']],
  ['reliability_index', ['saidi', 'saifi', 'caidi', 'reliability index']],
  ['weather', ['weather', 'rain', 'sandstorm warning', 'الطقس', 'امطار', 'الارصاد']],
  ['forecast', ['tomorrow', 'next week', 'next month', 'next year', 'forecast', 'peak season', 'غدا', 'بكره', 'الاسبوع القادم', 'الشهر القادم', 'توقعات الطلب']],
  ['unrelated', ['football', 'match', 'stock price', 'share price', 'recipe', 'movie', 'مباراه', 'سهم', 'وصفه', 'فيلم']],
]

function riyadhDayStart(clockMs: number) {
  return startOfRiyadhDay(clockMs)
}

/** "at 13:00", "at 1 pm", "الساعه 12:30", "an hour ago", "last 3 hours". */
export function parseTime(s: string, clockMs: number): { atMs?: number; sinceMs?: number; sinceEvent: boolean } {
  const day = riyadhDayStart(clockMs)
  const out: { atMs?: number; sinceMs?: number; sinceEvent: boolean } = { sinceEvent: /since the (trip|event|fault|incident)|منذ (الفصل|الحادث|العطل)/.test(s) }
  const hm = s.match(/(?:at|around|by|الساعه|عند|في)\s*(\d{1,2})(?::|\.)(\d{2})\s*(am|pm|ص|م)?/) ?? s.match(/(\d{1,2}):(\d{2})\s*(am|pm|ص|م)?/)
  const hOnly = !hm ? s.match(/(?:at|around|by|الساعه)\s*(\d{1,2})\s*(am|pm|ص|م|o'?clock)\b/) : null
  const m = hm ?? hOnly
  if (m) {
    let h = Number(m[1])
    const min = hm ? Number(hm[2]) : 0
    const ap = hm ? hm[3] : hOnly![2]
    if ((ap === 'pm' || ap === 'م') && h < 12) h += 12
    if ((ap === 'am' || ap === 'ص') && h === 12) h = 0
    if (h <= 23 && min <= 59) out.atMs = day + h * HOUR + min * MINUTE
  }
  const ago = s.match(/(\d+|an?|one|two|three)\s*(hour|hours|hr|hrs|minutes|mins)\s*ago/) ?? s.match(/قبل\s*(\d+|ساعه|ساعتين|نصف ساعه)\s*(ساعات|ساعه|دقيقه|دقائق)?/)
  if (ago) {
    const raw = ago[1]
    const n = /^\d+$/.test(raw) ? Number(raw) : raw === 'ساعتين' || raw === 'two' ? 2 : raw === 'three' ? 3 : raw === 'نصف ساعه' ? 0.5 : 1
    const unit = ago[2] && /min|دقي/.test(ago[2]) ? MINUTE : HOUR
    out.atMs = clockMs - n * unit
  }
  const last = s.match(/(?:last|past|previous)\s*(\d+|few|two|three|six)?\s*(hours|hour|hrs)/) ?? s.match(/(?:اخر|خلال)\s*(\d+|ساعتين|ثلاث|ست)?\s*(ساعات|ساعه)/)
  if (last) {
    const raw = last[1]
    const n = !raw ? 1 : /^\d+$/.test(raw) ? Number(raw) : ({ few: 3, two: 2, three: 3, six: 6, ساعتين: 2, ثلاث: 3, ست: 6 } as Record<string, number>)[raw] ?? 3
    out.sinceMs = clockMs - Math.min(12, n) * HOUR
  }
  if (out.atMs !== undefined && out.atMs > clockMs) out.atMs = undefined
  return out
}

const GENERIC = new Set(['north', 'south', 'east', 'west', 'central', 'industrial', 'شمال', 'جنوب', 'شرق', 'غرب', 'وسط', 'الصناعيه'])

function substationMatches(s: string) {
  const exact = new Set<string>()
  const partial = new Set<string>()
  for (const ss of SNAPSHOT.substations) {
    const num = ss.id.slice(-3)
    const en = fold(ss.name.en)
    const ar = fold(ss.name.ar)
    if (s.includes(fold(ss.id)) || s.includes(en) || s.includes(ar) || wordRe(num).test(s)) {
      exact.add(ss.id)
      continue
    }
    const tokens = [...en.replace(/\s*\d+$/, '').split(/[\s-]+/), ...ar.replace(/\s*\d+$/, '').split(/\s+/)].filter((w) => w.length >= (/^[\u0600-\u06FF]/.test(w) ? 3 : 4) && !GENERIC.has(w))
    if (tokens.some((w) => wordRe(w).test(s))) partial.add(ss.id)
  }
  return { exact: [...exact], partial: [...partial] }
}

export function parseSlots(question: string, clockMs: number): Slots {
  const s = standardise(question)
  const regionIds = SNAPSHOT.regions.filter((r) => {
    const names = [fold(r.name.en), fold(r.name.ar), ...(REGION_ALIASES[r.id] ?? []).map(fold)]
    return names.some((n) => n.length >= 3 && wordRe(n).test(s))
  }).map((r) => r.id)

  const { exact, partial } = substationMatches(s)
  // A partial name that is also a region ("Riyadh") reads as the region; one that is unique reads as that substation.
  const partialOnly = partial.filter((id) => !exact.includes(id))
  const partialRegions = new Set(partialOnly.map((id) => SNAPSHOT.substations.find((x) => x.id === id)!.regionId))
  const partialIsRegion = partialOnly.length > 0 && [...partialRegions].every((r) => regionIds.includes(r))
  let substationIds = exact
  let ambiguous: string[] = []
  if (!exact.length && partialOnly.length === 1 && !partialIsRegion) substationIds = partialOnly
  else if (!exact.length && partialOnly.length > 1 && !partialIsRegion) ambiguous = partialOnly

  const transformerIds = SNAPSHOT.transformers.filter((t) => s.includes(fold(t.id))).map((t) => t.id)
  const letter = s.match(/(?:transformer|tx|محول|المحول)[\s-]*([abc])\b/)?.[1]?.toUpperCase()
  const feederIds = SNAPSHOT.feeders.filter((f) => s.includes(fold(f.id))).map((f) => f.id)
  const facilityIds = SNAPSHOT.criticalFacilities.filter((c) => s.includes(fold(c.name.en)) || s.includes(fold(c.name.ar))).map((c) => c.id)
  const facilityCategory = FACILITY.find(([, t]) => hasAny(s, t))?.[0]

  const metric = METRICS.find(([, t]) => hasAny(s + ' ', t))?.[0]
  const grouping = GROUPINGS.find(([, t]) => t.some((w) => wordRe(fold(w)).test(s)))?.[0]

  const r = s.replace(/top[\s-]?oil/g, 'oil')
  const nMatch = r.match(/(?:top|اعلي|اكثر|اكبر|اول|اسوا)\s*(\d+|one|two|three|four|five|ten|ثلاث|ثلاثه|خمس|خمسه|اربع|اربعه)/)
  const explicitN = !!nMatch
  const n = nMatch ? (/^\d+$/.test(nMatch[1]) ? Number(nMatch[1]) : NUM_WORDS[nMatch[1]] ?? 3) : 1
  const asc = RANK_ASC.some((w) => r.includes(fold(w)))
  const desc = RANK_DESC.some((w) => (r + ' ').includes(fold(w)))
  const rank = asc || desc || explicitN ? { dir: asc && !desc ? ('asc' as const) : ('desc' as const), n: Math.min(10, Math.max(1, n)), explicitN } : undefined

  const compare = hasAny(s, [' vs ', ' vs. ', 'versus', 'compare', 'compared', 'comparison', 'difference between', 'قارن', 'مقارنه', 'الفرق بين'])
  const count = hasAny(s, ['how many', 'number of', 'count of', 'كم عدد', 'عدد ']) || /^كم\s/.test(s)
  const trend = hasAny(s, ['trend', 'rising', 'increasing', 'falling', 'decreasing', 'going up', 'going down', 'getting worse', 'getting better', 'over time', 'changed', 'change over', 'still going up', 'climbing', 'يرتفع', 'تغير', 'تغيرت', 'يزيد', 'ينخفض', 'يتحسن', 'يسوء', 'اتجاه', 'تطور'])

  const t = parseTime(s, clockMs)
  const budget = s.match(/(\d+(?:\.\d+)?)\s*(m\b|million|mn|مليون|ملايين)/) ?? s.match(/(?:sar|ريال)\s*(\d+(?:\.\d+)?)/)
  const pct = s.match(/(\d+(?:\.\d+)?)\s*(%|٪|percent|بالمئه|في المئه)/)
  const outOfScope = OUT_OF_SCOPE.find(([, terms]) => terms.some((w) => wordRe(fold(w).trim()).test(s)))?.[0]

  return {
    text: s,
    substationIds,
    ambiguousSubstations: ambiguous,
    transformerIds,
    transformerLetter: transformerIds.length ? undefined : letter,
    feederIds,
    regionIds,
    facilityIds,
    facilityCategory,
    metric,
    grouping,
    rank,
    compare,
    count,
    trend,
    atMs: t.atMs,
    sinceMs: t.sinceMs,
    sinceEvent: t.sinceEvent,
    budgetSarM: budget ? Number(budget[1]) : undefined,
    demandPct: pct ? Number(pct[1]) : undefined,
    outOfScope,
  }
}

const JOINERS = [
  /[?؟]\s+(?=\S)/,
  /\s+and also\s+/,
  /,?\s+and\s+(?=(?:what|which|how|when|why|is|are|who|where|show|tell)\b)/,
  /\s+(?=و(?:ما|ماذا|كم|هل|مت[يى]|من|[أا]ين|لماذا|كيف|[أا]ي)\s)/,
  /\s+ثم\s+/,
]

/** Splits "X and what about Y" into separately answerable parts. */
export function splitParts(question: string): string[] {
  let parts = [question.trim()]
  for (const re of JOINERS) parts = parts.flatMap((p) => p.split(re))
  return parts
    .map((p) => p.replace(/^و(?=(?:ما|ماذا|كم|هل|متى|متي|من|أين|اين|لماذا|كيف|أي|اي)\s)/, '').trim())
    .filter((p) => p.replace(/[?؟.!]/g, '').trim().split(/\s+/).length >= 2)
}
