import { SNAPSHOT } from '../../data/snapshot'
import { toMs } from '../../domain/time'
import type { Bilingual } from '../../domain/types'
import { askExpert, go, startInvestigation } from '../../app/controllers'
import { useApp } from '../../app/store'

export interface StoryStep {
  title: Bilingual
  narration: Bilingual
  durationMs: number
  enter: () => void
  /** Autoplay waits for this before advancing. */
  ready?: () => boolean
  playUntilUtc?: string
}

const t = (hhmm: string) => `2026-08-12T${hhmm}:00Z`
const later = (ms: number, fn: () => void) => setTimeout(fn, ms)
const lang = () => useApp.getState().locale

export const STORY: StoryStep[] = [
  {
    title: { en: 'National situation', ar: 'الوضع الوطني' },
    narration: {
      en: '12:55 in Riyadh on a peak summer day. Riyadh regional demand is 220 MW above forecast and available capacity is 380 MW lower. Jeddah is restoring a cable fault.',
      ar: 'الساعة 12:55 في الرياض في يوم ذروة صيفي. الطلب الإقليمي في الرياض أعلى من التوقع بـ 220 ميجاواط والسعة المتاحة أقل بـ 380 ميجاواط. جدة تستعيد عطل كابل.',
    },
    durationMs: 11000,
    enter: () => {
      const s = useApp.getState()
      s.resetSession()
      s.setClock(toMs(t('09:55')))
      s.setLayer('outage')
      go('/')
    },
  },
  {
    title: { en: 'A transformer trips', ar: 'فصل محول' },
    narration: {
      en: 'At 13:05 the overtemperature protection on North Riyadh 247 transformer A operates. Six feeders lose supply, including a hospital feeder.',
      ar: 'الساعة 13:05 تعمل حماية الحرارة على المحول A في شمال الرياض 247. تنقطع التغذية عن ستة مغذيات من بينها مغذي مستشفى.',
    },
    durationMs: 12000,
    playUntilUtc: t('10:12'),
    enter: () => {
      const s = useApp.getState()
      go('/')
      s.backToKingdom()
      s.setClock(toMs(t('09:58')))
      s.setClockSpeed(60)
      s.setClockPlaying(true)
    },
  },
  {
    title: { en: 'Drill into Riyadh', ar: 'التعمق في الرياض' },
    narration: {
      en: 'Ninety minutes later the remaining transformer is above its alarm temperature. We move from the Kingdom to Riyadh and to the substation.',
      ar: 'بعد تسعين دقيقة تجاوز المحول المتبقي حرارة الإنذار. ننتقل من المملكة إلى الرياض ثم إلى المحطة.',
    },
    durationMs: 9000,
    enter: () => {
      const s = useApp.getState()
      s.setClockPlaying(false)
      s.setClock(toMs(SNAPSHOT.defaultClockUtc))
      go('/')
      s.selectRegion('riyadh')
      later(1900, () => useApp.getState().selectSubstation('SS-RYD-247'))
    },
  },
  {
    title: { en: 'Substation investigation', ar: 'التحقيق في المحطة' },
    narration: {
      en: 'Loading against limits, temperature trends, the one-line diagram and the timeline. The cause is a suspected driver until inspection confirms it.',
      ar: 'التحميل مقابل الحدود واتجاهات الحرارة والمخطط الأحادي والجدول الزمني. السبب مشتبه به حتى يؤكده الفحص.',
    },
    durationMs: 12000,
    enter: () => {
      const s = useApp.getState()
      if (s.substationId !== 'SS-RYD-247') s.selectSubstation('SS-RYD-247', { fly: false })
      go('/outages')
    },
  },
  {
    title: { en: 'Ask the expert', ar: 'اسأل الخبير' },
    narration: {
      en: 'The executive asks one question in their own language. The expert answers from the current scope and keeps the context for follow-ups.',
      ar: 'يطرح المسؤول سؤالاً واحداً بلغته. يجيب الخبير من النطاق الحالي ويحتفظ بالسياق لأسئلة المتابعة.',
    },
    durationMs: 9000,
    enter: () => {
      void askExpert(lang() === 'ar' ? 'بماذا يجب أن أقلق الآن؟' : 'What should I be concerned about right now?')
    },
  },
  {
    title: { en: 'The operations team investigates', ar: 'فريق العمليات يحقق' },
    narration: {
      en: 'Topology, diagnostics and customer specialists work in parallel, then planning, validation and briefing. Every result carries its tool inputs and evidence.',
      ar: 'يعمل متخصصو الطوبولوجيا والتشخيص وأثر العملاء بالتوازي، ثم التخطيط والتحقق والإحاطة. كل نتيجة تحمل مدخلات أداتها وأدلتها.',
    },
    durationMs: 8000,
    ready: () => {
      const s = useApp.getState()
      const run = s.activeRunId ? s.runs[s.activeRunId] : undefined
      return !!run && run.state !== 'running'
    },
    enter: () => {
      const s = useApp.getState()
      s.setPlanning({ budgetSarM: 5, demandGrowthPct: 0, windowHours: 12 })
      startInvestigation(lang() === 'ar' ? 'تحقيق في حادث شمال الرياض 247' : 'Investigate the North Riyadh 247 incident')
      useApp.getState().setAgentExpanded(true)
    },
  },
  {
    title: { en: 'Compare options within budget', ar: 'مقارنة الخيارات ضمن الميزانية' },
    narration: {
      en: 'SAR 5 million restores every interrupted customer within 12 hours. SAR 7 million restores no more customers, but removes the second-trip exposure on the remaining transformer.',
      ar: '5 ملايين ريال تستعيد جميع العملاء المنقطعين خلال 12 ساعة. 7 ملايين لا تستعيد عملاء أكثر لكنها تزيل خطر الفصل الثاني على المحول المتبقي.',
    },
    durationMs: 14000,
    enter: () => {
      const s = useApp.getState()
      s.setAgentExpanded(false)
      go('/planning')
      later(5500, () => void askExpert(lang() === 'ar' ? 'ما الذي يتغير مع 7 مليون ريال؟' : 'What changes with SAR 7 million?'))
    },
  },
  {
    title: { en: 'Executive brief and action', ar: 'الملخص التنفيذي والإجراء' },
    narration: {
      en: 'A bilingual brief, ready to print or share, and a local action assigned for operational review. Nothing is switched or dispatched from this screen.',
      ar: 'ملخص ثنائي اللغة جاهز للطباعة أو المشاركة، وإجراء محلي محال للمراجعة التشغيلية. لا يتم أي تحويل أو إرسال من هذه الشاشة.',
    },
    durationMs: 12000,
    enter: () => {
      useApp.getState().setAgentExpanded(false)
      go('/briefs')
    },
  },
  {
    title: { en: 'How it works, on Cloudera', ar: 'كيف يعمل، على Cloudera' },
    narration: {
      en: 'The same trip, end to end: the breaker event is ingested, detected in seconds, stored once with lineage, and investigated by agents that call audited tools before the language model writes a word.',
      ar: 'الفصل نفسه من البداية إلى النهاية: يُستوعب حدث القاطع، ويُكتشف خلال ثوانٍ، ويُحفظ مرة واحدة مع تتبع الأصل، ويحقق فيه وكلاء يستدعون أدوات مدققة قبل أن يكتب النموذج اللغوي أي كلمة.',
    },
    durationMs: 16000,
    enter: () => {
      const s = useApp.getState()
      s.setAgentExpanded(false)
      go('/architecture')
      later(500, () => useApp.getState().requestArchTrace('incident'))
    },
  },
]
