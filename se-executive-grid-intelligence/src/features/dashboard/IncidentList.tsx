import { SNAPSHOT } from '../../data/operationalSnapshot'
import { useDashboard } from '../../app/store'

export function IncidentList() {
  const locale = useDashboard((s) => s.locale)
  const incidentId = useDashboard((s) => s.incidentId)
  const selectIncident = useDashboard((s) => s.selectIncident)

  return (
    <ul className="space-y-2">
      {SNAPSHOT.incidents.map((inc) => (
        <li key={inc.id}>
          <button
            type="button"
            onClick={() => selectIncident(inc.id)}
            className={`w-full text-start rounded-lg border p-3 text-sm ${
              incidentId === inc.id ? 'border-se-blue bg-se-pale' : 'border-se-border bg-white'
            }`}
          >
            <span
              className={`inline-block w-2 h-2 rounded-full me-2 ${
                inc.severity === 'major' ? 'bg-se-severity-med' : 'bg-gray-400'
              }`}
            />
            {locale === 'ar' ? inc.titleAr : inc.titleEn}
          </button>
        </li>
      ))}
    </ul>
  )
}
