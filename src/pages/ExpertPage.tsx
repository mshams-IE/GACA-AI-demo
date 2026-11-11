import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { ChatPanel } from '../components/ChatPanel'
import { ScenarioControls } from '../components/ScenarioControls'
import { expertKpis } from '../data/expertMeta'
import { useAppStore } from '../store/appStore'
import type { ExpertId } from '../types'
import { downloadBrief } from '../utils/brief'

const ids: ExpertId[] = [
  'customer-revenue',
  'grid-operations',
  'strategy-growth',
  'data-commercial',
]

export function ExpertPage() {
  const { expertId } = useParams()
  const id = ids.includes(expertId as ExpertId) ? (expertId as ExpertId) : 'customer-revenue'
  const { t } = useTranslation()
  const locale = useAppStore((s) => s.locale)
  const session = useAppStore((s) => s.sessions[id])
  const lastAssistant = [...session.messages].reverse().find((m) => m.role === 'assistant')

  return (
    <div id="brief-root" className="presentation-scale space-y-6">
      <header>
        <h1 className="text-2xl font-bold text-se-green">{t(`experts.${id}`)}</h1>
        <p className="text-sm text-gray-600">{t('actions.simulated')}</p>
      </header>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {expertKpis[id].map((k) => (
          <div key={k.label} className="rounded-lg bg-white border border-se-green/15 p-3">
            <p className="text-xs text-gray-500">{locale === 'ar' ? k.labelAr : k.label}</p>
            <p className="text-lg font-semibold text-se-ink">
              {locale === 'ar' ? k.valueAr : k.value}
            </p>
          </div>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-6">
        <div>
          <h2 className="text-sm font-semibold text-se-green mb-2">
            {locale === 'ar' ? 'سيناريو تفاعلي' : 'Interactive scenario'}
          </h2>
          <ScenarioControls expertId={id} />
        </div>
        <div>
          <h2 className="text-sm font-semibold text-se-green mb-2">
            {locale === 'ar' ? 'تحدث مع بياناتك' : 'Talk to your data'}
          </h2>
          <ChatPanel expertId={id} />
        </div>
      </div>
      <button
        type="button"
        className="no-print rounded-lg border border-se-green px-4 py-2 text-sm font-semibold text-se-green hover:bg-se-green hover:text-white"
        onClick={() =>
          downloadBrief({
            expertId: id,
            expertTitle: t(`experts.${id}`),
            locale,
            narrative:
              locale === 'ar'
                ? lastAssistant?.contentAr ?? lastAssistant?.content
                : lastAssistant?.content,
            traceId: session.lastTraceId,
          })
        }
      >
        {t('actions.downloadBrief')}
      </button>
    </div>
  )
}
