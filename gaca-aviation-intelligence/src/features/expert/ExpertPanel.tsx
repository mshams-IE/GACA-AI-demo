import { Maximize2 } from 'lucide-react'
import { useMemo } from 'react'
import { useLocation } from 'react-router-dom'
import { airportById } from '../../data/aviation/master'
import type { Bilingual } from '../../domain/types'
import { go } from '../../app/controllers'
import { useT } from '../../app/i18n'
import { useApp } from '../../app/store'
import { expertById } from '../experts/catalog'
import { ChatThread, Composer, ExpertAvatar, REPORT_BOT, ReportBotAvatar, useLastFollowUps } from './chat'

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export const REPORT_PROMPTS: Bilingual[] = [
  L('Which airport has the most delays today?', 'أي مطار لديه أكثر تأخير اليوم؟'),
  L('How is Jeddah today?', 'ما وضع جدة اليوم؟'),
  L('How many flights are there across the Kingdom today?', 'كم عدد الرحلات في المملكة اليوم؟'),
  L('Will Jeddah run out of capacity this week?', 'هل ستتجاوز جدة طاقتها هذا الأسبوع؟'),
]

/** Questions that fit each page; the current expert's own starters lead. */
export const ROUTE_PROMPTS: Record<string, Bilingual[]> = {
  '/predict': [L('Why should we prioritise Jeddah over Riyadh?', 'لماذا يجب إعطاء الأولوية لمطار جدة مقارنة بمطار الرياض؟'), L('How accurate is the forecast?', 'ما دقة التوقعات؟'), L('What are the main risks in the coming Hajj season?', 'ما المخاطر الرئيسية في موسم الحج القادم؟')],
  '/ecosystem': [L('How is rail availability affecting airport congestion?', 'كيف يؤثر توفر القطارات على ازدحام المطار؟'), L('How will cargo operations affect passenger operations?', 'كيف ستؤثر عمليات الشحن على عمليات المسافرين؟')],
  '/simulator': [L('Compare airport-only, rail-only and coordinated interventions', 'قارن بين التدخل في المطار فقط والقطار فقط والتدخل المنسق'), L('What is the best combination of feasible interventions?', 'ما أفضل مزيج من التدخلات الممكنة؟'), L('What happens if rail capacity increases by 20%?', 'ماذا يحدث إذا زادت سعة القطار بنسبة 20%؟')],
  '/strategy': [L('Are we on track to achieve Vision 2030 aviation targets?', 'هل نحن على المسار الصحيح لتحقيق مستهدفات الطيران في رؤية 2030؟'), L('Which projects should we accelerate?', 'ما المشاريع التي يجب تسريعها؟'), L('Which airport looks fine but gives passengers a poor journey?', 'أي مطار يبدو جيداً لكن رحلة المسافر فيه ضعيفة؟')],
  '/briefs': [L('Prepare a coordinated national action plan', 'أعد خطة تنفيذية وطنية متكاملة'), L('Prepare a board-level report', 'أعد تقريراً لمجلس الإدارة')],
}

function useContextPrompts(followUp: boolean) {
  const { pathname } = useLocation()
  const airportId = useApp((s) => s.airportId)
  const last = useLastFollowUps()
  const report = useApp((s) => s.view === 'report')
  const expertId = useApp((s) => s.expertId)
  return useMemo(() => {
    if (report) return [...(followUp ? last : []), ...REPORT_PROMPTS].filter((q, i, all) => all.findIndex((x) => x.en === q.en) === i).slice(0, 6)
    const e = expertById(expertId)
    const a = airportId ? airportById(airportId) : undefined
    const local = a ? [L(`How is ${a.name.en} doing?`, `ما وضع ${a.name.ar}؟`)] : []
    const list = [...(followUp ? last : []), ...local, ...(ROUTE_PROMPTS[pathname] ?? []), ...e.starters]
    return list.filter((q, i, all) => all.findIndex((x) => x.en === q.en) === i).slice(0, 8)
  }, [pathname, airportId, followUp, last, report, expertId])
}

export function ExpertPanel() {
  const { t, p, locale } = useT()
  const chatCount = useApp((s) => s.chat.length)
  const airportId = useApp((s) => s.airportId)
  const mode = useApp((s) => s.expertMode)
  const expert = expertById(useApp((s) => s.expertId))
  const ap = airportId ? airportById(airportId) : undefined
  const prompts = useContextPrompts(chatCount > 0)
  const report = useApp((s) => s.view === 'report')
  if (report) return <ReportChatPanel prompts={prompts} />
  return (
    <section className="flex min-h-0 flex-1 flex-col" data-testid="expert-panel" data-expert={expert.id}>
      <header className="flex items-center gap-3 px-4 pb-2 pt-3">
        <ExpertAvatar expertId={expert.id} size={40} online />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[1.02rem] font-semibold" data-testid="panel-expert-name">
            {p(expert.persona)} · {p(expert.name)}
          </h2>
          <div className="truncate text-[0.72rem] text-muted">
            {t('scope')}: {report ? (locale === 'ar' ? 'التقرير الحالي' : "Today's report") : ap ? p(ap.name) : t('national')}
            {mode.kind === 'model' && mode.model && (
              <span className="ms-1.5" data-testid="expert-model" dir="ltr">
                · {mode.model}
              </span>
            )}
          </div>
        </div>
        <button type="button" className="btn btn-ghost !px-3 !py-1.5 !text-[0.8rem]" onClick={() => go(`/experts/${expert.id}/chat`)} data-testid="panel-open-chat">
          <Maximize2 size={14} aria-hidden />
          {locale === 'ar' ? 'فتح المحادثة' : 'Open chat'}
        </button>
      </header>
      <ChatThread
        welcome={
          <div className="rounded-2xl bg-se-surface p-4 text-[0.88rem] leading-relaxed text-[#33476E]">
            {p(expert.intro)}
          </div>
        }
      />
      <Composer prompts={prompts} />
    </section>
  )
}

/** Today's report: a standard chatbot that answers only from the report's own counts and declines the rest. */
function ReportChatPanel({ prompts }: { prompts: { en: string; ar: string }[] }) {
  const { p, locale } = useT()
  return (
    <section className="flex min-h-0 flex-1 flex-col" data-testid="expert-panel" data-expert="report">
      <header className="flex items-center gap-3 px-4 pb-2 pt-3">
        <ReportBotAvatar size={40} />
        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[1.02rem] font-semibold" data-testid="panel-expert-name">
            {p(REPORT_BOT)}
          </h2>
          <div className="truncate text-[0.72rem] text-muted">{locale === 'ar' ? 'يجيب من هذا التقرير فقط' : 'Answers from this report only'}</div>
        </div>
      </header>
      <ChatThread
        welcome={
          <div className="rounded-2xl bg-se-surface p-4 text-[0.88rem] leading-relaxed text-[#33476E]" data-testid="report-bot-intro">
            {p({
              en: "Ask about today's flights, delays, cancellations and passengers by airport. Forecasts, capacity, rail, cargo and causes are not in this report; switch to With Digital Experts for those.",
              ar: 'اسأل عن رحلات اليوم وتأخيراتها وإلغاءاتها ومسافريها حسب المطار. التوقعات والطاقة والقطار والشحن والأسباب ليست في هذا التقرير؛ انتقل إلى الخبراء الرقميين لذلك.',
            })}
          </div>
        }
      />
      <Composer prompts={prompts} placeholder={locale === 'ar' ? 'اسأل عن هذا التقرير…' : 'Ask about this report…'} />
    </section>
  )
}
