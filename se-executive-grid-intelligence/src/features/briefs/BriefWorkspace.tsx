import { SNAPSHOT } from '../../data/operationalSnapshot'
import { useDashboard } from '../../app/store'

export function BriefWorkspace() {
  const locale = useDashboard((s) => s.locale)
  const incidentId = useDashboard((s) => s.incidentId)
  const agentRun = useDashboard((s) => s.agentRun)
  const budget = useDashboard((s) => s.budgetSarM)
  const actions = useDashboard((s) => s.actions)
  const addAction = useDashboard((s) => s.addAction)
  const clockUtc = useDashboard((s) => s.clockUtc)

  const incident = SNAPSHOT.incidents.find((i) => i.id === incidentId)
  const rec = agentRun?.recommendation

  const download = () => {
    const html = `<!DOCTYPE html><html lang="${locale}" dir="${locale === 'ar' ? 'rtl' : 'ltr'}">
<head><meta charset="utf-8"/><title>Executive Brief</title></head>
<body style="font-family:system-ui;max-width:720px;margin:2rem auto">
<h1>${locale === 'ar' ? 'ملخص تنفيذي' : 'Executive Brief'}</h1>
<p><b>${incident?.titleEn}</b></p>
<p>Snapshot: ${clockUtc}</p>
<p>${rec?.narrativeEn ?? 'Run agents to generate recommendation.'}</p>
<p>Budget: SAR ${budget}M</p>
</body></html>`
    const blob = new Blob([html], { type: 'text/html' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'se-grid-executive-brief.html'
    a.click()
  }

  return (
    <div className="space-y-4">
      <article className="bg-white border border-se-border rounded-xl p-6 print-friendly" id="brief-print">
        <h2 className="text-2xl font-bold text-se-navy">
          {locale === 'ar' ? 'ملخص تنفيذي' : 'Executive Brief'}
        </h2>
        <p className="text-sm text-gray-600 mt-1">
          {incident ? (locale === 'ar' ? incident.titleAr : incident.titleEn) : '—'}
        </p>
        <p className="mt-4 text-lg leading-relaxed">
          {rec ? (locale === 'ar' ? rec.narrativeAr : rec.narrativeEn) : locale === 'ar' ? 'شغّل وكلاء التحقيق لإنشاء التوصية.' : 'Run investigation agents to generate recommendation.'}
        </p>
        <p className="text-sm mt-4">
          {locale === 'ar' ? 'الميزانية' : 'Budget'}: SAR {budget}M · Run: {agentRun?.id ?? '—'}
        </p>
      </article>
      <div className="flex gap-2 no-print">
        <button type="button" className="bg-se-blue text-white px-4 py-2 rounded-lg text-sm" onClick={download}>
          {locale === 'ar' ? 'تنزيل' : 'Download'}
        </button>
        <button type="button" className="border border-se-border px-4 py-2 rounded-lg text-sm" onClick={() => window.print()}>
          {locale === 'ar' ? 'طباعة PDF' : 'Print to PDF'}
        </button>
        <button
          type="button"
          className="border border-se-green text-se-navy px-4 py-2 rounded-lg text-sm"
          onClick={() =>
            addAction({
              id: `act-${Date.now()}`,
              owner: 'Grid Operations Review',
              actionEn: 'Review restoration plan — North Riyadh 247',
              actionAr: 'مراجعة خطة الاستعادة — شمال الرياض 247',
              dueAtUtc: new Date(Date.now() + 86400000).toISOString(),
              status: 'open',
              briefId: 'brief-current',
              runId: agentRun?.id,
            })
          }
        >
          {locale === 'ar' ? 'تعيين للمراجعة التشغيلية' : 'Assign for operational review'}
        </button>
      </div>
      {actions.length > 0 && (
        <ul className="text-sm space-y-2">
          {actions.map((a) => (
            <li key={a.id} className="border border-se-border rounded p-2">
              {locale === 'ar' ? a.actionAr : a.actionEn} — {a.status}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
