import { SNAPSHOT } from '../../data/operationalSnapshot'
import { useDashboard } from '../../app/store'
import { unservedLoadMw } from '../../domain/analytics'

export function SubstationPanel() {
  const locale = useDashboard((s) => s.locale)
  const substationId = useDashboard((s) => s.substationId)
  const incidentId = useDashboard((s) => s.incidentId)
  if (!substationId) return null
  const ss = SNAPSHOT.substations.find((s) => s.id === substationId)
  if (!ss) return null
  const transformers = SNAPSHOT.transformers.filter((t) => t.substationId === ss.id)
  const feeders = SNAPSHOT.feeders.filter((f) => f.substationId === ss.id)
  const incidents = SNAPSHOT.incidents.filter((i) => i.substationId === ss.id)
  const mw = unservedLoadMw(SNAPSHOT, incidentId)

  return (
    <div className="rounded-xl border border-se-border bg-white p-4 space-y-3 text-sm">
      <h3 className="text-lg font-bold text-se-navy">
        {locale === 'ar' ? ss.nameAr : ss.nameEn}{' '}
        <span className="text-xs font-mono text-gray-500">{ss.id}</span>
      </h3>
      <p>
        {locale === 'ar' ? 'الحالة' : 'Status'}: <strong>{ss.status}</strong> · {ss.voltageKv} kV ·{' '}
        {locale === 'ar' ? 'الرصد' : 'Observed'}: {ss.observedAtUtc} UTC
      </p>
      <p>
        {locale === 'ar' ? 'حمولة غير مُخدمة' : 'Unserved load'}: <strong>{mw} MW</strong> (
        {locale === 'ar' ? 'محسوبة من المغذيات المتوقفة' : 'from interrupted feeders'})
      </p>
      <section>
        <h4 className="font-semibold text-se-blue">{locale === 'ar' ? 'المحولات' : 'Transformers'}</h4>
        <ul className="mt-1 space-y-1">
          {transformers.map((t) => (
            <li key={t.id} className="font-mono text-xs">
              {t.id}: {t.loadMw} MW / {t.ratingMva} MVA · {t.tempC}°C · {t.condition}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h4 className="font-semibold text-se-blue">{locale === 'ar' ? 'المغذيات' : 'Feeders'}</h4>
        <ul className="mt-1 space-y-1">
          {feeders.map((f) => (
            <li key={f.id} className="text-xs">
              {f.name} — {f.loadMw} MW {f.interrupted ? '· interrupted' : ''}
              {f.connectsTo?.length ? ` · tie ${f.connectsTo.join(',')}` : ''}
            </li>
          ))}
        </ul>
      </section>
      {incidents[0] && (
        <p className="text-xs text-gray-700 border-t border-se-border pt-2">
          {locale === 'ar' ? incidents[0].suspectedDriverAr : incidents[0].suspectedDriverEn}
        </p>
      )}
    </div>
  )
}
