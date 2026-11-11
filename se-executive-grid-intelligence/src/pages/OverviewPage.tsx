import { AlertTriangle } from 'lucide-react'
import { SNAPSHOT } from '../data/snapshot'
import { formatTime, toMs } from '../domain/time'
import { KpiRow } from '../features/dashboard/KpiRow'
import { IncidentList, RegionalReserve } from '../features/dashboard/IncidentList'
import { GridMap } from '../features/map/GridMap'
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
      <div className="grid gap-5 2xl:grid-cols-[minmax(0,1fr)_27rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="card h-[max(30rem,calc(100vh-33rem))] overflow-hidden !rounded-[20px]">
          <GridMap />
        </div>
        <div className="flex min-h-0 flex-col gap-5">
          <Card title={t('priorityIncidents')} className="min-h-0">
            <div className="scroll-thin max-h-[calc(100vh-36rem)] min-h-[12rem] overflow-y-auto pe-1">
              <IncidentList limit={5} />
            </div>
          </Card>
          <Card title={t('regionalReserve')}>
            <RegionalReserve />
          </Card>
        </div>
      </div>
    </div>
  )
}
