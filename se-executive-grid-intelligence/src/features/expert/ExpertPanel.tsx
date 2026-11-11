import { useState } from 'react'
import { useDashboard } from '../../app/store'
import { SNAPSHOT } from '../../data/operationalSnapshot'
import { answerExpert } from '../../services/expert'
import { runAgentPipeline } from '../../services/orchestrator'

const prompts = {
  ar: [
    'بماذا يجب أن أقلق الآن؟',
    'ما الذي حدث في المحطة المحددة؟',
    'أي عملاء ومنشآت حرجة متأثرة؟',
    'قارن خيارات الاستجابة ضمن 5 مليون ريال',
    'أعد ملخصي التنفيذي',
  ],
  en: [
    'What should I be concerned about right now?',
    'What happened at the selected substation?',
    'Which customers and critical facilities are affected?',
    'Compare response options within SAR 5 million',
    'Prepare my executive brief',
  ],
}

export function ExpertPanel() {
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const locale = useDashboard((s) => s.locale)
  const clockUtc = useDashboard((s) => s.clockUtc)
  const regionId = useDashboard((s) => s.regionId)
  const substationId = useDashboard((s) => s.substationId)
  const incidentId = useDashboard((s) => s.incidentId)
  const budgetSarM = useDashboard((s) => s.budgetSarM)
  const scope = { clockUtc, regionId, substationId, incidentId, budgetSarM }
  const chat = useDashboard((s) => s.chat)
  const addChat = useDashboard((s) => s.addChat)
  const setAgentRun = useDashboard((s) => s.setAgentRun)

  const ask = async (q: string) => {
    if (!q.trim()) return
    const reply = answerExpert(q, { ...scope, snapshot: SNAPSHOT, locale })
    addChat({
      id: `c-${Date.now()}`,
      question: q,
      questionScope: { ...scope },
      replyEn: reply.conclusionEn,
      replyAr: reply.conclusionAr,
    })
    if (reply.runSuggested) {
      setBusy(true)
      try {
        const run = await runAgentPipeline(
          SNAPSHOT,
          q,
          {
            clockUtc: scope.clockUtc,
            regionId: scope.regionId,
            substationId: scope.substationId,
            incidentId: scope.incidentId,
            budgetSarM: scope.budgetSarM,
          },
          () => {},
        )
        setAgentRun(run)
      } finally {
        setBusy(false)
      }
    }
  }

  return (
    <div className="rounded-xl border border-se-border bg-white p-4 flex flex-col gap-3 h-full">
      <h3 className="text-sm font-semibold text-se-blue">
        {locale === 'ar' ? 'الخبير الرقمي للشبكة والعمليات' : 'Grid & Operations Digital Expert'}
      </h3>
      <div className="flex-1 overflow-y-auto space-y-2 text-sm max-h-48">
        {chat.map((m) => (
          <div key={m.id} className="rounded-lg bg-se-surface p-2">
            <p className="text-xs text-gray-500">{m.question}</p>
            <p className="mt-1">{locale === 'ar' ? m.replyAr : m.replyEn}</p>
            {m.stale && (
              <p className="text-xs text-amber-700 mt-1">
                {locale === 'ar' ? 'قديم — تغيّر النطاق' : 'Stale — scope changed'}
              </p>
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-1">
        {prompts[locale].map((p) => (
          <button
            key={p}
            type="button"
            className="text-[10px] px-2 py-1 rounded-full border border-se-border hover:bg-se-pale"
            onClick={() => void ask(p)}
          >
            {p}
          </button>
        ))}
      </div>
      <div className="flex gap-2">
        <input
          className="flex-1 border border-se-border rounded-lg px-2 py-2 text-sm"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void ask(input)}
          placeholder={locale === 'ar' ? 'اسأل بالعربية أو الإنجليزية…' : 'Ask in English or Arabic…'}
        />
        <button
          type="button"
          disabled={busy}
          className="bg-se-blue text-white px-3 rounded-lg text-sm font-semibold disabled:opacity-50"
          onClick={() => void ask(input).then(() => setInput(''))}
        >
          {busy ? '…' : locale === 'ar' ? 'إرسال' : 'Send'}
        </button>
      </div>
    </div>
  )
}
