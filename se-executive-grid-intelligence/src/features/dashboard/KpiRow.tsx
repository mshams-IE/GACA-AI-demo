import {
  activeIncidents,
  interruptedCustomers,
  restorationProgress,
  substationsNeedingAttention,
} from '../../domain/analytics'
import { SNAPSHOT } from '../../data/operationalSnapshot'
import { useDashboard } from '../../app/store'

export function KpiRow() {
  const locale = useDashboard((s) => s.locale)
  const clockUtc = useDashboard((s) => s.clockUtc)
  const incidentId = useDashboard((s) => s.incidentId)
  const active = activeIncidents(SNAPSHOT, clockUtc)
  const interrupted = interruptedCustomers(SNAPSHOT, clockUtc).connections
  const attention = substationsNeedingAttention(SNAPSHOT).length
  const progress = restorationProgress(SNAPSHOT, incidentId, clockUtc)

  const items = [
    {
      en: 'Active outage incidents',
      ar: 'حوادث انقطاع نشطة',
      value: String(active.length),
    },
    {
      en: 'Customers interrupted',
      ar: 'عملاء متأثرون',
      value: interrupted.toLocaleString(locale === 'ar' ? 'ar-SA' : 'en-US'),
    },
    {
      en: 'Substations needing attention',
      ar: 'محطات تحتاج انتباه',
      value: String(attention),
    },
    {
      en: 'Restoration progress',
      ar: 'تقدم الاستعادة',
      value: `${progress.pct.toFixed(0)}%`,
    },
  ]

  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
      {items.map((k) => (
        <div key={k.en} className="bg-white border border-se-border rounded-xl p-4">
          <p className="text-xs text-gray-600">{locale === 'ar' ? k.ar : k.en}</p>
          <p className="text-4xl font-bold text-se-navy mt-1 tabular-nums">{k.value}</p>
        </div>
      ))}
    </div>
  )
}
