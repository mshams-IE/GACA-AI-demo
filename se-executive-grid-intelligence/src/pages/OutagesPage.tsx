import { GridMap } from '../features/map/GridMap'
import { SubstationPanel } from '../features/substation/SubstationPanel'
import { IncidentList } from '../features/dashboard/IncidentList'
import { SNAPSHOT } from '../data/operationalSnapshot'
import { useDashboard } from '../app/store'

export function OutagesPage() {
  const locale = useDashboard((s) => s.locale)
  const incidentId = useDashboard((s) => s.incidentId)
  const incident = SNAPSHOT.incidents.find((i) => i.id === incidentId)

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <GridMap height="500px" />
      <div className="space-y-4">
        <IncidentList />
        <SubstationPanel />
        {incident && (
          <section className="bg-white border border-se-border rounded-xl p-4">
            <h3 className="font-semibold text-se-blue">{locale === 'ar' ? 'الجدول الزمني' : 'Event timeline'}</h3>
            <ol className="mt-2 space-y-2 text-sm">
              {incident.milestones.map((m) => (
                <li key={m.atUtc}>
                  <span className="font-mono text-xs text-gray-500">{m.atUtc}</span> —{' '}
                  {locale === 'ar' ? m.labelAr : m.labelEn}
                </li>
              ))}
            </ol>
          </section>
        )}
      </div>
    </div>
  )
}
