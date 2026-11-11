import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { feasibleOptions } from '../../domain/analytics'
import { SNAPSHOT } from '../../data/operationalSnapshot'
import { useDashboard } from '../../app/store'

export function PlanningCompare() {
  const locale = useDashboard((s) => s.locale)
  const budget = useDashboard((s) => s.budgetSarM)
  const setBudget = useDashboard((s) => s.setBudget)
  const substationId = useDashboard((s) => s.substationId ?? 'SS-RYD-247')
  const feasible = feasibleOptions(SNAPSHOT, budget, substationId)

  const chart = feasible.map((o) => ({
    name: locale === 'ar' ? o.labelAr.slice(0, 18) : o.id,
    customers: o.customersRestored,
    cost: o.costSarM,
  }))

  return (
    <div className="space-y-4">
      <label className="block text-sm">
        {locale === 'ar' ? `الميزانية (مليون ريال): ${budget}` : `Budget (SAR M): ${budget}`}
        <input
          type="range"
          min={3}
          max={8}
          step={0.5}
          value={budget}
          onChange={(e) => setBudget(Number(e.target.value))}
          className="w-full"
        />
      </label>
      <div className="h-48">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chart}>
            <XAxis dataKey="name" tick={{ fontSize: 10 }} />
            <YAxis />
            <Tooltip />
            <Bar dataKey="customers" fill="#0066CC" name="Customers restored" />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <ul className="space-y-2 text-sm">
        {feasible.map((o) => (
          <li key={o.id} className="border border-se-border rounded-lg p-3">
            <p className="font-semibold">{locale === 'ar' ? o.labelAr : o.labelEn}</p>
            <p className="text-xs text-gray-600">
              SAR {o.costSarM}M · {o.durationHoursMin}–{o.durationHoursMax}h ·{' '}
              {o.customersRestored} {locale === 'ar' ? 'توصيلة' : 'connections'} ·{' '}
              {locale === 'ar' ? 'تعرض متبقي' : 'remaining exposure'} {o.remainingExposure}
            </p>
          </li>
        ))}
        {feasible.length === 0 && (
          <p className="text-sm text-gray-600">
            {locale === 'ar'
              ? 'لا خيارات إضافية ضمن الميزانية أو المتطلبات.'
              : 'No additional feasible options at this budget or prerequisites.'}
          </p>
        )}
      </ul>
    </div>
  )
}
