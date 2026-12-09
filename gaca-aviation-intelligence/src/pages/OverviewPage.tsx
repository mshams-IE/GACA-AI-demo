import { AlertTriangle } from 'lucide-react'
import { useMemo } from 'react'
import { DATA_VERSION } from '../data/aviation/master'
import { storyFacts } from '../domain/facts'
import { formatTime } from '../domain/time'
import { KpiRow } from '../features/dashboard/KpiRow'
import { PriorityAirports } from '../features/dashboard/PriorityAirports'
import { AviationMap } from '../features/map/AviationMap'
import { AgentDock } from '../features/agents/AgentPanel'
import { ExpertPanel } from '../features/expert/ExpertPanel'
import { Card } from '../features/shared/ui'
import { useT } from '../app/i18n'
import { useApp } from '../app/store'
import { ReportKpis, ReportTable, useReportDates } from '../features/report/ReportViews'
import { airportById } from '../data/aviation/master'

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

function ReportOverview() {
  const { p } = useT()
  const d = useReportDates()
  return (
    <div className="space-y-5 p-6" data-testid="page-overview" data-view="report">
      <PageHeader
        title={p({ en: 'Daily aviation operations report', ar: 'تقرير عمليات الطيران اليومي' })}
        subtitle={p({ en: `Flights, delays and cancellations by airport · ${d.today} to ${d.time}`, ar: `الرحلات والتأخير والإلغاء حسب المطار · ${d.today} حتى ${d.time}` })}
      />
      <ReportKpis />
      <div className="card h-[26rem] overflow-hidden !rounded-[20px] xl:h-[30rem]" data-testid="overview-map">
        <AviationMap />
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" data-testid="overview-row">
        <Card title={p({ en: 'Airports today, most delayed first', ar: 'المطارات اليوم، الأكثر تأخيراً أولاً' })} className="flex min-h-0 flex-col xl:h-[46rem]">
          <div className="min-h-0 flex-1 overflow-auto">
            <ReportTable />
          </div>
        </Card>
        <div className="card flex min-h-[34rem] flex-col overflow-hidden xl:h-[46rem]">
          <ExpertPanel />
        </div>
      </div>
    </div>
  )
}

export function OverviewPage() {
  const report = useApp((s) => s.view === 'report')
  return report ? <ReportOverview /> : <CommandCenter />
}

function CommandCenter() {
  const { t, p, locale } = useT()
  const clockMs = useApp((s) => s.clockMs)
  const f = useMemo(() => storyFacts(), [])
  const ar = locale === 'ar'
  const conv = airportById(f.reportTop.airportId)!
  const top = airportById(f.riskTop.airportId)!
  return (
    <div className="space-y-5 p-6" data-testid="page-overview">
      <PageHeader title={t('navOverview')} subtitle={`${t('kingdom')} · ${formatTime(clockMs, locale)} · ${DATA_VERSION}`}>
        <div className="flex max-w-[46rem] items-start gap-2 rounded-2xl border border-[#F2D49B] bg-sev-amber-soft px-4 py-2.5 text-[0.85rem] text-[#7a4d00]" data-testid="headline-insight">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>
            {ar
              ? `يضع تقرير اليوم ${conv.city.ar} في المقدمة بسبب ${f.reportTop.delayed} رحلة متأخرة، لكن الخبراء الرقميين يتوقعون أن تتجاوز ${top.city.ar} طاقتها خلال ${f.breachInHours} ساعة.`
              : `Today's report puts ${conv.city.en} first with ${f.reportTop.delayed} delayed departures, but the Digital Experts predict ${top.city.en} will exceed its capacity in ${f.breachInHours} hours.`}
          </span>
        </div>
      </PageHeader>
      <KpiRow />
      <div className="card h-[max(34rem,calc(100vh-30rem))] overflow-hidden !rounded-[20px]" data-testid="overview-map">
        <AviationMap />
      </div>
      <div className="grid gap-5 xl:h-[44rem] xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]" data-testid="overview-row">
        <div className="card flex min-h-[34rem] flex-col overflow-hidden">
          <AgentDock embedded />
        </div>
        <Card title={p({ en: 'Where risk is building', ar: 'أين تتصاعد المخاطر' })} className="flex min-h-0 flex-col">
          <div className="scroll-thin min-h-[12rem] flex-1 overflow-y-auto pe-1 xl:min-h-0">
            <PriorityAirports limit={6} />
          </div>
        </Card>
        <div className="card flex min-h-[34rem] flex-col overflow-hidden">
          <ExpertPanel />
        </div>
      </div>
    </div>
  )
}
