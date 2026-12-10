import { MessageSquare, SlidersHorizontal, TrainFront, Wrench, X } from 'lucide-react'
import { useEffect, useMemo } from 'react'
import { Bar, CartesianGrid, ComposedChart, Legend as RLegend, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { EXPERIENCE, journeyIndex, STAGE_LABEL, STAGES, terminalScore } from '../../data/aviation/experience'
import { airportById, MAINTENANCE, orgById, RAIL_STATIONS, REGION_NAMES, SIM_TODAY } from '../../data/aviation/master'
import { addDays, opsDay } from '../../data/aviation/operations'
import { FACTORS, riskBand, riskOf } from '../../domain/models/risk'
import type { Bilingual } from '../../domain/types'
import { askExpert, go } from '../../app/controllers'
import { fmtInt, useT } from '../../app/i18n'
import { useApp } from '../../app/store'
import { BandChip, SourceTag } from '../shared/ui'

const L = (en: string, ar: string): Bilingual => ({ en, ar })

/** Airport drill-down. Today's report shows what happened; the expert view adds what is coming and why. */
export function AirportDialog() {
  const id = useApp((s) => s.reportAirportId)
  const close = () => useApp.getState().openAirport(undefined)
  useEffect(() => {
    if (!id) return
    const on = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [id])
  if (!id || !airportById(id)) return null
  return (
    <div className="fixed inset-0 z-[75] flex items-center justify-center bg-se-navy/40 p-4 backdrop-blur-[2px] md:p-8" onClick={close} data-testid="airport-dialog">
      <div className="card scroll-thin max-h-full w-full max-w-[72rem] overflow-y-auto !p-0" onClick={(e) => e.stopPropagation()}>
        <AirportBody id={id} onClose={close} />
      </div>
    </div>
  )
}

function AirportBody({ id, onClose }: { id: string; onClose: () => void }) {
  const { t, p, locale } = useT()
  const ar = locale === 'ar'
  const report = useApp((s) => s.view === 'report')
  const a = airportById(id)!
  const today = opsDay(id, SIM_TODAY)!
  const series = useMemo(
    () =>
      Array.from({ length: report ? 8 : 16 }, (_, i) => addDays(SIM_TODAY, i - 7)).map((d) => {
        const o = opsDay(id, d)
        return { date: d.slice(5), pax: o?.pax ?? null, capacity: o?.capacity ?? null, delayed: o?.delayedDepartures ?? null, forecast: d > SIM_TODAY }
      }),
    [id, report],
  )
  const risk = riskOf(id)
  const maint = MAINTENANCE.filter((m) => m.airportId === id)
  const station = RAIL_STATIONS.find((s) => s.airportId === id)
  const px = EXPERIENCE.find((e) => e.airportId === id)
  return (
    <div>
      <div className="flex items-start justify-between gap-4 border-b border-se-line px-6 py-5">
        <div>
          <div className="eyebrow">
            {a.id} · {a.icao} · {p(REGION_NAMES[a.regionId])}
          </div>
          <h2 className="mt-1 text-[1.7rem] font-semibold leading-tight text-se-navy">{p(a.name)}</h2>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-[0.85rem] text-muted">
            {p(a.operator)}
            {!report && <BandChip band={riskBand(risk.score)} score={risk.score} />}
            <SourceTag kind="synthetic" />
          </div>
        </div>
        <button type="button" onClick={onClose} className="rounded-full p-2 text-muted hover:bg-se-surface hover:text-se-navy" aria-label={t('collapse')} data-testid="airport-dialog-close">
          <X size={22} />
        </button>
      </div>
      <div className="grid gap-4 px-6 py-5 sm:grid-cols-2 xl:grid-cols-5">
        {[
          [t('flights'), fmtInt(today.scheduledFlights)],
          [t('delayed'), fmtInt(today.delayedDepartures)],
          [t('cancelled'), fmtInt(today.cancellations)],
          [t('otp'), `${Math.round(today.otp * 100)}%`],
          [t('passengers'), fmtInt(today.pax)],
        ].map(([l, v]) => (
          <div key={l} className="rounded-2xl bg-se-surface px-4 py-3">
            <div className="num text-[1.5rem] font-semibold text-se-navy">{v}</div>
            <div className="text-[0.8rem] text-muted">{l}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-5 px-6 pb-6 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="rounded-2xl border border-se-line p-4">
          <div className="mb-2 font-semibold text-se-navy">
            {report ? (ar ? 'المسافرون والتأخير خلال الأسبوع الماضي' : 'Passengers and delays, last week') : ar ? 'المسافرون مقابل الطاقة المعلنة · سبعة أيام ماضية وثمانية قادمة' : 'Passengers against declared capacity · last 7 days and next 8'}
          </div>
          <div className="h-[16rem]" dir="ltr">
            <ResponsiveContainer>
              <ComposedChart data={series} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#EEF1F6" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} width={40} />
                <Tooltip formatter={(v) => fmtInt(Number(v))} />
                <RLegend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="pax" name={ar ? 'المسافرون' : 'Passengers'} fill="var(--color-se-blue)" radius={[4, 4, 0, 0]} fillOpacity={0.85} />
                {!report && <Line dataKey="capacity" name={ar ? 'الطاقة المعلنة' : 'Declared capacity'} stroke="#D92D20" strokeWidth={2} dot={false} strokeDasharray="5 4" />}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {!report && <div className="mt-1 text-[0.72rem] text-muted">{ar ? 'الأيام بعد اليوم توقعات من النموذج.' : 'Days after today are model forecasts.'}</div>}
        </div>
        {report ? (
          <div className="rounded-2xl border border-dashed border-se-line p-4 text-[0.88rem] text-muted" data-testid="report-limit">
            {ar
              ? 'يعرض التقرير الحالي ما حدث اليوم فقط. لا يحتوي على توقعات أو طاقة استيعابية أو بيانات القطار أو الصيانة أو تجربة المسافر. بدّل إلى عرض الخبراء الرقميين لرؤيتها.'
              : "Today's report shows only what happened today. It holds no forecasts, capacity, rail, maintenance or passenger-journey data. Switch to the Digital Experts view to see them."}
          </div>
        ) : (
          <div className="rounded-2xl border border-se-line p-4" data-testid="risk-factors">
            <div className="mb-2 font-semibold text-se-navy">{ar ? 'لماذا هذه الدرجة' : 'Why this score'}</div>
            <ul className="space-y-1.5 text-[0.82rem]">
              {[...risk.contributions]
                .sort((x, y) => y.points - x.points)
                .map((c) => (
                  <li key={c.factor}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium">{p(FACTORS[c.factor].label)}</span>
                      <span className="num text-muted">{c.points.toFixed(1)}</span>
                    </div>
                    <div className="mt-0.5 h-1.5 rounded-full bg-se-surface">
                      <div className="h-1.5 rounded-full" style={{ width: `${(c.points / (FACTORS[c.factor].weight * 100)) * 100}%`, background: orgById(FACTORS[c.factor].owner).color }} />
                    </div>
                    <div className="text-[0.72rem] text-muted">
                      {p(orgById(FACTORS[c.factor].owner).short)} · {p(c.detail)}
                    </div>
                  </li>
                ))}
            </ul>
          </div>
        )}
      </div>
      {!report && (
        <div className="grid gap-5 px-6 pb-6 md:grid-cols-3">
          <div className="rounded-2xl border border-se-line p-4 text-[0.84rem]">
            <div className="mb-2 flex items-center gap-1.5 font-semibold text-se-navy">
              <Wrench size={15} /> {ar ? 'أعمال الصيانة (مطارات القابضة)' : 'Planned works (Matarat)'}
            </div>
            {maint.length ? (
              <ul className="space-y-2">
                {maint.map((m) => (
                  <li key={m.id}>
                    <div className="font-medium">{p(m.asset)}</div>
                    <div className="text-[0.75rem] text-muted">
                      {m.fromDate} → {m.toDate} · −{fmtInt(m.capacityLoss)} {ar ? 'مسافر/يوم' : 'pax/day'} · {m.deferrable ? (ar ? 'قابلة للتأجيل' : 'deferrable') : ar ? 'غير قابلة للتأجيل' : 'not deferrable'}
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="text-muted">{ar ? 'لا أعمال مخططة.' : 'No planned works.'}</div>
            )}
          </div>
          <div className="rounded-2xl border border-se-line p-4 text-[0.84rem]">
            <div className="mb-2 flex items-center gap-1.5 font-semibold text-se-navy">
              <TrainFront size={15} /> {ar ? 'الربط البري والسككي' : 'Rail and ground links'}
            </div>
            {station ? <div>{p(L(`Direct Haramain station: ${station.name.en}`, `محطة مباشرة لقطار الحرمين: ${station.name.ar}`))}</div> : <div className="text-muted">{ar ? 'لا محطة قطار في الصالة.' : 'No rail station at the terminal.'}</div>}
          </div>
          <div className="rounded-2xl border border-se-line p-4 text-[0.84rem]">
            <div className="mb-2 font-semibold text-se-navy">{ar ? 'رحلة المسافر (1–5)' : 'Passenger journey (1–5)'}</div>
            {px ? (
              <>
                <ul className="space-y-0.5">
                  {STAGES.map((s) => (
                    <li key={s} className="flex justify-between">
                      <span>{p(STAGE_LABEL[s])}</span>
                      <span className={`num font-semibold ${px.stages[s] < 3.2 ? 'text-sev-red' : ''}`}>{px.stages[s].toFixed(1)}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-1.5 text-[0.72rem] text-muted">
                  {ar ? `داخل الصالة ${terminalScore(px).toFixed(1)} · الرحلة كاملة ${journeyIndex(px).toFixed(1)}` : `In terminal ${terminalScore(px).toFixed(1)} · whole journey ${journeyIndex(px).toFixed(1)}`}
                </div>
              </>
            ) : (
              <div className="text-muted">{ar ? 'لا يوجد مسح لهذا المطار.' : 'No survey for this airport.'}</div>
            )}
          </div>
        </div>
      )}
      {!report && (
        <div className="flex flex-wrap gap-2 border-t border-se-line px-6 py-4">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              onClose()
              void askExpert(ar ? `ما وضع ${a.name.ar}؟` : `How is ${a.name.en} doing?`)
            }}
          >
            <MessageSquare size={16} /> {ar ? 'اسأل الخبير' : 'Ask the expert'}
          </button>
          {id === 'JED' && (
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                onClose()
                go('/simulator')
              }}
              data-testid="open-simulator"
            >
              <SlidersHorizontal size={16} /> {ar ? 'محاكاة التدخلات' : 'Simulate interventions'}
            </button>
          )}
        </div>
      )}
    </div>
  )
}
