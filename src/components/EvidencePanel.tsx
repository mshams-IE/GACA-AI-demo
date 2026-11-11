import { useTranslation } from 'react-i18next'
import type { EvidencePackage } from '../types'

export function EvidencePanel({
  open,
  onClose,
  evidence,
}: {
  open: boolean
  onClose: () => void
  evidence?: EvidencePackage
}) {
  const { t } = useTranslation()
  const ar = document.documentElement.lang === 'ar'

  if (!open || !evidence) return null

  return (
    <div className="no-print fixed inset-y-0 end-0 z-40 w-full max-w-lg bg-white border-s border-se-green/20 p-6 overflow-y-auto">
      <header className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-semibold text-se-green">{t('verify.title')}</h2>
        <button type="button" onClick={onClose} className="text-sm text-gray-600 hover:text-se-green">
          ✕
        </button>
      </header>
      <section className="mb-4">
        <h3 className="text-sm font-semibold text-se-ink">{t('verify.products')}</h3>
        <ul className="mt-2 text-sm list-disc ps-5">
          {evidence.dataProducts.map((p) => (
            <li key={p.id}>{ar ? p.nameAr : p.name}</li>
          ))}
        </ul>
      </section>
      <section className="mb-4">
        <h3 className="text-sm font-semibold text-se-ink">{t('verify.assumptions')}</h3>
        <ul className="mt-2 text-sm list-disc ps-5">
          {(ar ? evidence.assumptionsAr : evidence.assumptions).map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      </section>
      <section className="mb-4">
        <h3 className="text-sm font-semibold text-se-ink">{t('verify.calculations')}</h3>
        <ul className="mt-2 text-sm list-disc ps-5">
          {(ar ? evidence.calculationsAr : evidence.calculations).map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>
      <section>
        <h3 className="text-sm font-semibold text-se-ink">{t('verify.trace')}</h3>
        <ul className="mt-2 space-y-2 text-sm font-mono">
          {evidence.trace.map((tr) => (
            <li key={tr.at + tr.action} className="rounded bg-se-surface px-2 py-1">
              <span className="text-se-green">{tr.at}</span> — {ar ? tr.actionAr : tr.action}
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
