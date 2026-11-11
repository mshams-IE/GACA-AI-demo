import { useDashboard } from '../app/store'
import { SNAPSHOT } from '../data/operationalSnapshot'
import { AgentOpsPanel } from '../features/agents/AgentOpsPanel'
import { ExpertPanel } from '../features/expert/ExpertPanel'
import { IncidentList } from '../features/dashboard/IncidentList'
import { KpiRow } from '../features/dashboard/KpiRow'
import { GridMap } from '../features/map/GridMap'
import { runAgentPipeline } from '../services/orchestrator'
import { SubstationPanel } from '../features/substation/SubstationPanel'

export function OverviewPage() {
  const locale = useDashboard((s) => s.locale)
  const agentRun = useDashboard((s) => s.agentRun)
  const setAgentRun = useDashboard((s) => s.setAgentRun)
  const clockUtc = useDashboard((s) => s.clockUtc)
  const regionId = useDashboard((s) => s.regionId)
  const substationId = useDashboard((s) => s.substationId)
  const incidentId = useDashboard((s) => s.incidentId)
  const budgetSarM = useDashboard((s) => s.budgetSarM)
  const scope = { clockUtc, regionId, substationId, incidentId, budgetSarM }
  const presenterActive = useDashboard((s) => s.presenterActive)
  const setPresenter = useDashboard((s) => s.setPresenter)

  const runInvestigation = async () => {
    const run = await runAgentPipeline(
      SNAPSHOT,
      'Executive investigation',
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
  }

  return (
    <div className="space-y-6">
      <KpiRow />
      <p className="text-sm text-se-navy bg-se-pale border border-se-border rounded-lg px-4 py-3">
        {locale === 'ar'
          ? 'التوصية: ركز على حادث شمال الرياض 247 — حمل صيفي على المحول مع انقطاع مغذيين.'
          : 'Executive insight: Prioritize North Riyadh 247 — summer transformer loading with feeder outages.'}
      </p>
      <div className="grid xl:grid-cols-3 gap-4">
        <div className="xl:col-span-2 space-y-4">
          <GridMap height="420px" />
          <SubstationPanel />
        </div>
        <div className="space-y-4">
          <h3 className="text-sm font-semibold">{locale === 'ar' ? 'أولوية الحوادث' : 'Incident priority'}</h3>
          <IncidentList />
          <ExpertPanel />
        </div>
      </div>
      <section>
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-lg font-bold text-se-navy">
            {locale === 'ar' ? 'فريق عمليات الذكاء الاصطناعي' : 'AI Operations Team'}
          </h2>
          <div className="flex gap-2 text-xs">
            <button type="button" className="px-3 py-1 border rounded" onClick={() => void runInvestigation()}>
              {locale === 'ar' ? 'تحقيق' : 'Run investigation'}
            </button>
            {presenterActive && (
              <>
                <button type="button" className="px-2 py-1 border rounded" onClick={() => setPresenter(true, 1)}>
                  {locale === 'ar' ? 'التالي' : 'Advance'}
                </button>
                <button type="button" className="px-2 py-1 border rounded" onClick={() => setPresenter(false, 0)}>
                  {locale === 'ar' ? 'إيقاف العرض' : 'End presenter'}
                </button>
              </>
            )}
            <button
              type="button"
              className="px-2 py-1 border rounded text-gray-600"
              onClick={() => setPresenter(!presenterActive)}
            >
              {locale === 'ar' ? 'وضع العرض' : 'Presenter mode'}
            </button>
          </div>
        </div>
        <div className="grid lg:grid-cols-4 gap-4">
          <div className="lg:col-span-2">
            <AgentOpsPanel run={agentRun} />
          </div>
        </div>
      </section>
    </div>
  )
}
