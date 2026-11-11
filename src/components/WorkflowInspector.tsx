import { useTranslation } from 'react-i18next'
import type { WorkflowStep } from '../types'

const stepLabels: Record<WorkflowStep['id'], string> = {
  scope: 'workflow.scope',
  policy: 'workflow.policy',
  analysis: 'workflow.analysis',
  evidence: 'workflow.evidence',
}

export function WorkflowInspector({
  open,
  onClose,
  steps,
}: {
  open: boolean
  onClose: () => void
  steps?: WorkflowStep[]
}) {
  const { t } = useTranslation()
  const locale = document.documentElement.lang === 'ar' ? 'ar' : 'en'

  if (!open) return null

  return (
    <div className="no-print fixed inset-y-0 end-0 z-40 w-full max-w-md bg-white border-s border-se-green/20 p-6 overflow-y-auto">
      <header className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-se-green">{t('workflow.title')}</h2>
        <button
          type="button"
          onClick={onClose}
          className="text-sm text-gray-600 hover:text-se-green"
        >
          ✕
        </button>
      </header>
      <ol className="space-y-4">
        {(steps ?? []).map((step) => (
          <li key={step.id} className="rounded-lg border border-gray-200 p-3">
            <p className="text-xs uppercase tracking-wide text-se-green font-semibold">
              {t(stepLabels[step.id])}
            </p>
            <p className="mt-1 text-sm text-gray-800">
              {locale === 'ar' ? step.detailAr : step.detail}
            </p>
          </li>
        ))}
      </ol>
    </div>
  )
}
