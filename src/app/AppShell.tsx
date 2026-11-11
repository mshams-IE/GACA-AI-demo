import { useTranslation } from 'react-i18next'
import { NavLink, Outlet, useParams } from 'react-router-dom'
import { EvidencePanel } from '../components/EvidencePanel'
import { WorkflowInspector } from '../components/WorkflowInspector'
import { expertOrder } from '../data/expertMeta'
import { useAppStore } from '../store/appStore'
import type { ExpertId } from '../types'

export function AppShell() {
  const { t } = useTranslation()
  const locale = useAppStore((s) => s.locale)
  const setLocale = useAppStore((s) => s.setLocale)
  const presentationMode = useAppStore((s) => s.presentationMode)
  const togglePresentation = useAppStore((s) => s.togglePresentation)
  const verifyOpen = useAppStore((s) => s.verifyOpen)
  const workflowOpen = useAppStore((s) => s.workflowOpen)
  const setVerifyOpen = useAppStore((s) => s.setVerifyOpen)
  const setWorkflowOpen = useAppStore((s) => s.setWorkflowOpen)
  const sessions = useAppStore((s) => s.sessions)
  const { expertId } = useParams()
  const activeExpert = expertOrder.includes(expertId as ExpertId)
    ? (expertId as ExpertId)
    : 'customer-revenue'
  const session = sessions[activeExpert]

  const navClass = ({ isActive }: { isActive: boolean }) =>
    `block rounded-lg px-3 py-2 text-sm ${
      isActive ? 'bg-se-green text-white' : 'text-se-ink hover:bg-white'
    }`

  return (
    <div className="min-h-screen flex flex-col">
      <header className="no-print bg-se-green text-white">
        <div className="max-w-7xl mx-auto px-4 py-4 flex flex-wrap items-center gap-4 justify-between">
          <div className="flex items-center gap-3">
            <img src="/branding/se-mark.svg" alt="" className="h-10 w-10" />
            <div>
              <h1 className="text-lg font-bold">{t('appTitle')}</h1>
              <p className="text-xs text-white/80">{t('tagline')}</p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className="text-xs rounded-full border border-white/40 px-3 py-1"
              onClick={() => setLocale('en')}
            >
              {t('actions.localeEn')}
            </button>
            <button
              type="button"
              className="text-xs rounded-full border border-white/40 px-3 py-1"
              onClick={() => setLocale('ar')}
            >
              {t('actions.localeAr')}
            </button>
            <button
              type="button"
              className="text-xs rounded-full bg-white/15 px-3 py-1"
              onClick={togglePresentation}
            >
              {presentationMode ? t('actions.presentationOff') : t('actions.presentationOn')}
            </button>
          </div>
        </div>
      </header>
      <div className="flex-1 max-w-7xl mx-auto w-full px-4 py-6 flex flex-col md:flex-row gap-6">
        <nav className="no-print md:w-56 shrink-0 space-y-1">
          <p className="text-xs font-semibold text-se-green uppercase tracking-wide mb-2">
            {t('nav.experts')}
          </p>
          {expertOrder.map((id) => (
            <NavLink key={id} to={`/expert/${id}`} className={navClass}>
              {t(`experts.${id}`)}
            </NavLink>
          ))}
          <NavLink to="/marketplace" className={navClass}>
            {t('nav.marketplace')}
          </NavLink>
          <NavLink to="/architecture" className={navClass}>
            {t('nav.architecture')}
          </NavLink>
          <p className="text-[10px] text-gray-500 mt-4 px-2">{t('actions.simulated')}</p>
        </nav>
        <main className="flex-1 min-w-0">
          <Outlet />
        </main>
      </div>
      <footer className="no-print border-t border-se-green/10 py-4 text-center text-xs text-gray-600">
        {t('footer.powered')}
        {locale === 'ar' ? '' : ' · Cloudera narrative (concept)'}
      </footer>
      <EvidencePanel
        open={verifyOpen}
        onClose={() => setVerifyOpen(false)}
        evidence={session.lastEvidence}
      />
      <WorkflowInspector
        open={workflowOpen}
        onClose={() => setWorkflowOpen(false)}
        steps={session.lastWorkflow}
      />
    </div>
  )
}
