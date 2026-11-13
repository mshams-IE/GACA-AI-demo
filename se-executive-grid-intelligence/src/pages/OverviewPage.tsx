import { AlertTriangle } from 'lucide-react'
import { SNAPSHOT } from '../data/snapshot'
import { formatTime, toMs } from '../domain/time'
import { KpiRow } from '../features/dashboard/KpiRow'
import { IncidentList, RegionalReserve } from '../features/dashboard/IncidentList'
import { GridMap } from '../features/map/GridMap'
import { AgentDock } from '../features/agents/AgentPanel'
import { ExpertPanel } from '../features/expert/ExpertPanel'
import { Card } from '../features/shared/ui'
import { useT } from '../app/i18n'
import { useApp } from '../app/store'

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[clamp(1.9rem,2.3vw,2.5rem)] font-semibold leading-tight tracking-tight text-se-navy">{title}</h1>
        {subtitle && <p className="mt-1 text-[1rem] text-muted">{subtitle}</p>}
      </div>
      {children}
    </div>
  )
}

export function OverviewPage() {
  const { t, p, locale } = useT()
  const clockMs = useApp((s) => s.clockMs)
  const regionId = useApp((s) => s.regionId)
  const region = SNAPSHOT.regions.find((r) => r.id === regionId)
  const stress = SNAPSHOT.stressEvents.find((e) => toMs(e.startsAtUtc) <= clockMs)
  return (
    <div className="space-y-5 p-6" data-testid="page-overview">
      <PageHeader
        title={t('navOverview')}
        subtitle={`${region ? p(region.name) : t('kingdom')} · ${formatTime(clockMs, locale)} · ${SNAPSHOT.version}`}
      >
        {stress && (
          <div className="flex max-w-[44rem] items-start gap-2 rounded-2xl border border-[#F2D49B] bg-sev-amber-soft px-4 py-2.5 text-[0.85rem] text-[#7a4d00]">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <span>
              <strong>{p(SNAPSHOT.regions.find((r) => r.id === stress.regionId)!.name)}: </strong>
              {p(stress.description)}
            </span>
          </div>
        )}
      </PageHeader>
      <KpiRow />
      <div className="card h-[max(34rem,calc(100vh-30rem))] overflow-hidden !rounded-[20px]" data-testid="overview-map">
        <GridMap />
      </div>
      <div className="grid gap-5 xl:h-[44rem] xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]" data-testid="overview-row">
        <div className="card flex min-h-[34rem] flex-col overflow-hidden">
          <AgentDock embedded />
        </div>
        <div className="flex min-h-0 flex-col gap-5">
          <Card title={t('priorityInsights')} className="flex min-h-0 flex-1 flex-col">
            <div className="scroll-thin min-h-[12rem] flex-1 overflow-y-auto pe-1 xl:min-h-0" data-testid="priority-insights">
              <IncidentList limit={5} />
            </div>
          </Card>
          <Card title={t('regionalReserve')}>
            <RegionalReserve />
          </Card>
        </div>
        <div className="card flex min-h-[34rem] flex-col overflow-hidden">
          <ExpertPanel />
        </div>
      </div>
    </div>
  )
}
