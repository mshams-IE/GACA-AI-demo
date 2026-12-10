import { useMemo } from 'react'
import { Area, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { airportById, orgById } from '../data/aviation/master'
import { datasetById } from '../data/aviation/catalog'
import { storyFacts } from '../domain/facts'
import { backtest } from '../domain/models/forecast'
import { BASE_DEMAND, HAJJ_DATES, NO_LEVERS, simulate, uncertainty } from '../domain/models/hajjModel'
import { conventionalRanking, FACTOR_IDS, FACTORS, riskBand, riskRanking } from '../domain/models/risk'
import type { Bilingual } from '../domain/types'
import { fmtInt, useT } from '../app/i18n'
import { useApp } from '../app/store'
import { BandChip, Card, SourceTag } from '../features/shared/ui'
import { PageHeader } from './OverviewPage'
import { dayLabel } from '../domain/dates'

const L = (en: string, ar: string): Bilingual => ({ en, ar })

/** Predictive Center: the risk ranking, the Jeddah forecast with its uncertainty, and how the models work. */
export function PredictPage() {
  const { t, p, locale } = useT()
  const ar = locale === 'ar'
  const openAirport = useApp((s) => s.openAirport)
  const f = storyFacts()
  const ranking = riskRanking().slice(0, 10)
  const conv = conventionalRanking().map((r) => r.airportId)
  const u = useMemo(() => uncertainty(), [])
  const base = useMemo(() => simulate(NO_LEVERS), [])
  const daily = base.days.map((d, i) => ({ date: d.date.slice(5), demand: d.demand, capacity: d.capacity, band: [u.band[i].lo, u.band[i].hi] as [number, number] }))
  const bt = useMemo(() => backtest(), [])
  return (
    <div className="space-y-5 p-6" data-testid="page-predict">
      <PageHeader title={t('navPredict')} subtitle={p(L('Where pressure is building in the next 7 days, why, and how sure the models are', 'أين يتصاعد الضغط خلال الأيام السبعة القادمة، ولماذا، وما مدى ثقة النماذج'))}>
        <SourceTag kind="synthetic" />
      </PageHeader>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card title={p(L('Airport risk ranking vs today’s delay report', 'ترتيب مخاطر المطارات مقابل تقرير التأخير اليوم'))}>
          <table className="w-full text-[0.84rem]" data-testid="risk-table">
            <thead className="text-[0.72rem] text-muted">
              <tr className="border-b border-se-line">
                <th className="py-2 text-start font-medium">{t('airport')}</th>
                <th className="py-2 text-start font-medium">{t('riskScore')}</th>
                <th className="py-2 text-start font-medium">{ar ? 'المساهمة حسب العامل' : 'Contribution by factor'}</th>
                <th className="py-2 text-end font-medium">{ar ? 'ترتيب التأخير' : 'Delay rank'}</th>
              </tr>
            </thead>
            <tbody>
              {ranking.map((r) => {
                const a = airportById(r.airportId)!
                return (
                  <tr key={r.airportId} className="cursor-pointer border-b border-se-line/70 hover:bg-se-surface" onClick={() => openAirport(r.airportId)} data-testid={`risk-row-${r.airportId}`}>
                    <td className="py-2">
                      <span className="font-semibold text-se-navy">{a.id}</span> <span className="text-muted">{p(a.city)}</span>
                    </td>
                    <td className="py-2">
                      <BandChip band={riskBand(r.score)} score={r.score} />
                    </td>
                    <td className="py-2">
                      <div className="flex h-3 w-full max-w-[16rem] overflow-hidden rounded-full bg-se-surface">
                        {r.contributions.map((c) => (
                          <div key={c.factor} title={`${p(FACTORS[c.factor].label)}: ${c.points}`} style={{ width: `${c.points}%`, background: orgById(FACTORS[c.factor].owner).color }} />
                        ))}
                      </div>
                    </td>
                    <td className="num py-2 text-end">{conv.indexOf(r.airportId) + 1}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          <div className="mt-3 flex flex-wrap gap-3 text-[0.72rem] text-muted">
            {FACTOR_IDS.map((id) => (
              <span key={id} className="inline-flex items-center gap-1">
                <span className="h-2.5 w-2.5 rounded-sm" style={{ background: orgById(FACTORS[id].owner).color }} />
                {p(FACTORS[id].label)} ({Math.round(FACTORS[id].weight * 100)})
              </span>
            ))}
          </div>
        </Card>
        <Card title={p(L('Jeddah: forecast demand against declared capacity', 'جدة: الطلب المتوقع مقابل الطاقة المعلنة'))}>
          <div className="h-[20rem]" dir="ltr" data-testid="jed-forecast">
            <ResponsiveContainer>
              <ComposedChart data={daily} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#EEF1F6" vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `${Math.round(v / 1000)}k`} width={42} domain={[120000, 'auto']} />
                <Tooltip formatter={(v) => (Array.isArray(v) ? v.map((x) => fmtInt(Number(x))).join(' – ') : fmtInt(Number(v)))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area dataKey="band" name={ar ? 'نطاق P10–P90' : 'P10–P90 band'} stroke="none" fill="var(--color-se-pale)" />
                <Line dataKey="demand" name={ar ? 'الطلب المتوقع' : 'Forecast demand'} stroke="var(--color-se-blue)" strokeWidth={2.5} dot />
                <Line dataKey="capacity" name={ar ? 'الطاقة المعلنة بعد الصيانة' : 'Declared capacity after works'} stroke="#D92D20" strokeDasharray="5 4" strokeWidth={2} dot={false} />
                <ReferenceLine x={f.breachDate.slice(5)} stroke="#D92D20" label={{ value: ar ? 'أول تجاوز' : 'first breach', fontSize: 10, fill: '#D92D20', position: 'top' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[0.82rem] text-[#33476E]" data-testid="breach-window">
            {ar
              ? `أول تجاوز متوقع بعد ${f.breachInHours} ساعة (${dayLabel(f.breachDate).ar}، ${String(f.breachHourLocal).padStart(2, '0')}:00). ضمن نطاق عدم اليقين: بين ${u.breachEarliest ?? '—'} و${u.breachLatest ?? '—'} ساعة.`
              : `First breach expected in ${f.breachInHours} hours (${dayLabel(f.breachDate).en}, ${String(f.breachHourLocal).padStart(2, '0')}:00). Within the uncertainty band: between ${u.breachEarliest ?? '—'} and ${u.breachLatest ?? '—'} hours.`}
          </p>
        </Card>
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <Card title={p(L('Forecast model', 'نموذج التوقع'))}>
          <ul className="space-y-1.5 text-[0.84rem] text-[#33476E]">
            <li>{ar ? 'انحدار لوغاريتمي خطي شهري مع أشهر السنة وحصة موسم الحج ورمضان.' : 'Monthly log-linear regression with month of year, Hajj-season share and Ramadan share.'}</li>
            <li>{ar ? `تدريب من ${bt.fit.trainFrom} إلى ${bt.fit.trainTo}، واختبار ${bt.months} شهراً لاحقاً.` : `Trained ${bt.fit.trainFrom} to ${bt.fit.trainTo}, tested on the following ${bt.months} months.`}</li>
            <li className="font-semibold" data-testid="mape">
              {ar ? `متوسط الخطأ المطلق (MAPE): ${(bt.mape * 100).toFixed(1)}%` : `Mean absolute percentage error (MAPE): ${(bt.mape * 100).toFixed(1)}%`}
            </li>
            <li>{ar ? 'الطلب اليومي لجدة: المقاعد المجدولة × معامل الإشغال المتوقع.' : 'Jeddah daily demand: scheduled seats × forecast load factor.'}</li>
          </ul>
        </Card>
        <Card title={p(L('Hourly capacity model', 'نموذج الطاقة الساعي'))}>
          <ul className="space-y-1.5 text-[0.84rem] text-[#33476E]">
            <li>{ar ? `طوابير ساعية للمعالجة والقطار والحافلات على ${HAJJ_DATES.length} أيام.` : `Hourly queues for processing, rail and buses over ${HAJJ_DATES.length} days.`}</li>
            <li>{ar ? `الطلب من ${fmtInt(BASE_DEMAND[0])} إلى ${fmtInt(Math.max(...BASE_DEMAND))} مسافر يومياً.` : `Demand from ${fmtInt(BASE_DEMAND[0])} to ${fmtInt(Math.max(...BASE_DEMAND))} passengers a day.`}</li>
            <li>{ar ? 'يتأثر بالصيانة ومقاعد القطار والحافلات ومعدات المناولة المشتركة.' : 'Affected by maintenance, rail seats, buses and the shared ground-handling pool.'}</li>
          </ul>
        </Card>
        <Card title={p(L('Data behind the score', 'البيانات خلف الدرجة'))}>
          <ul className="space-y-1 text-[0.8rem]">
            {FACTOR_IDS.map((id) => {
              const ds = datasetById(FACTORS[id].dataset)
              return (
                <li key={id} className="flex justify-between gap-2">
                  <code className="text-[0.74rem] text-se-navy" dir="ltr">
                    {FACTORS[id].dataset}
                  </code>
                  <span className="text-muted">{ds ? p(orgById(ds.owner).short) : ''}</span>
                </li>
              )
            })}
          </ul>
        </Card>
      </div>
    </div>
  )
}
