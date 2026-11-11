import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { suggestedPrompts } from '../data/expertMeta'
import { askSimulation } from '../simulation/engine'
import { useAppStore } from '../store/appStore'
import type { ExpertId } from '../types'

export function ChatPanel({ expertId }: { expertId: ExpertId }) {
  const { t } = useTranslation()
  const locale = useAppStore((s) => s.locale)
  const scenario = useAppStore((s) => s.scenario)
  const messages = useAppStore((s) => s.sessions[expertId].messages)
  const addMessage = useAppStore((s) => s.addMessage)
  const setSessionMeta = useAppStore((s) => s.setSessionMeta)
  const setWorkflowOpen = useAppStore((s) => s.setWorkflowOpen)
  const setVerifyOpen = useAppStore((s) => s.setVerifyOpen)
  const [input, setInput] = useState('')

  const submit = (text: string) => {
    const q = text.trim()
    if (!q) return
    addMessage(expertId, {
      id: `u-${Date.now()}`,
      role: 'user',
      content: q,
      createdAt: Date.now(),
    })
    const res = askSimulation({ expert: expertId, locale, question: q, scenario })
    addMessage(expertId, {
      id: `a-${Date.now()}`,
      role: 'assistant',
      content: res.narrative,
      contentAr: res.narrativeAr,
      traceId: res.traceId,
      evidence: res.evidence,
      workflow: res.workflow,
      createdAt: Date.now(),
    })
    setSessionMeta(expertId, {
      evidence: res.evidence,
      workflow: res.workflow,
      traceId: res.traceId,
    })
    setInput('')
  }

  return (
    <div className="presentation-scale flex flex-col rounded-xl border border-se-green/15 bg-white min-h-80">
      <div className="flex-1 overflow-y-auto p-4 space-y-3 max-h-96">
        {messages.length === 0 && (
          <p className="text-sm text-gray-500">{t('chat.placeholder')}</p>
        )}
        {messages.map((m) => (
          <div
            key={m.id}
            className={`rounded-lg px-3 py-2 text-sm ${
              m.role === 'user' ? 'bg-se-green text-white ms-8' : 'bg-se-surface me-8'
            }`}
          >
            <p>{locale === 'ar' && m.role === 'assistant' ? m.contentAr ?? m.content : m.content}</p>
            {m.stale && (
              <p className="mt-1 text-xs text-amber-700 font-medium">{t('chat.stale')}</p>
            )}
          </div>
        ))}
      </div>
      <div className="border-t border-gray-100 p-4 space-y-3">
        <div>
          <p className="text-xs font-semibold text-se-green mb-2">{t('chat.suggested')}</p>
          <div className="flex flex-wrap gap-2">
            {suggestedPrompts[expertId].map((p) => (
              <button
                key={p.en}
                type="button"
                className="text-xs rounded-full border border-se-green/30 px-3 py-1 hover:bg-se-green hover:text-white"
                onClick={() => submit(locale === 'ar' ? p.ar : p.en)}
              >
                {locale === 'ar' ? p.ar : p.en}
              </button>
            ))}
          </div>
        </div>
        <div className="flex gap-2 no-print">
          <input
            className="flex-1 rounded-lg border border-gray-300 px-3 py-2 text-sm"
            placeholder={t('chat.placeholder')}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && submit(input)}
          />
          <button
            type="button"
            className="rounded-lg bg-se-green px-4 py-2 text-sm font-semibold text-white"
            onClick={() => submit(input)}
          >
            {t('actions.send')}
          </button>
        </div>
        <div className="flex gap-2 no-print">
          <button
            type="button"
            className="text-xs underline text-se-green"
            onClick={() => setVerifyOpen(true)}
          >
            {t('actions.verify')}
          </button>
          <button
            type="button"
            className="text-xs underline text-se-green"
            onClick={() => setWorkflowOpen(true)}
          >
            {t('actions.workflow')}
          </button>
        </div>
      </div>
    </div>
  )
}
