import { useMemo, useState } from 'react'
import { Area, Bar, BarChart, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { cargoScenario, CARGO_HUBS, type CargoLevers } from '../data/aviation/cargo'
import { COMPLAINT_CATEGORIES, EXPERIENCE, journeyIndex, STAGE_LABEL, STAGES, terminalScore } from '../data/aviation/experience'
import { AIRPORTS, airportById, DESTINATIONS, orgById, PROJECTS, PUBLISHED } from '../data/aviation/master'
import { opsDay, WEATHER_EVENTS } from '../data/aviation/operations'
import { rankedOperators } from '../data/aviation/regulatory'
import { SIM_TODAY } from '../data/aviation/master'
import { cargoProjection, nationalCapacity, nationalProjection } from '../domain/models/forecast'
import type { Bilingual } from '../domain/types'
import { fmtInt, useT } from '../app/i18n'
import { useApp, type StrategyTab } from '../app/store'
import { Card, Segmented, SourceTag } from '../features/shared/ui'
import { PageHeader } from './OverviewPage'

const L = (en: string, ar: string): Bilingual => ({ en, ar })
type Tab = StrategyTab

export function StrategyPage() {
  const { t, p } = useT()
  const tab = useApp((s) => s.strategyTab)
  const setTab = useApp((s) => s.setStrategyTab)
  const tabs: { value: Tab; label: Bilingual }[] = [
    { value: 'vision', label: L('Vision 2030', 'رؤية 2030') },
    { value: 'cargo', label: L('Logistics hub', 'المركز اللوجستي') },
    { value: 'px', label: L('Passenger experience', 'تجربة المسافر') },
    { value: 'resilience', label: L('Resilience', 'المرونة') },
    { value: 'regulatory', label: L('Regulatory intelligence', 'الذكاء التنظيمي') },
  ]
  return (
    <div className="space-y-5 p-6" data-testid="page-strategy">
      <PageHeader title={t('navStrategy')} subtitle={p(L('Published national targets against synthetic performance and the models’ projections', 'المستهدفات الوطنية المنشورة مقابل الأداء المصطنع وتوقعات النماذج'))} />
      <Segmented<Tab> ariaLabel="strategy" value={tab} onChange={setTab} options={tabs.map((x) => ({ value: x.value, label: p(x.label) }))} />
      {tab === 'vision' && <Vision />}
      {tab === 'cargo' && <Cargo />}
      {tab === 'px' && <Experience />}
      {tab === 'resilience' && <Resilience />}
      {tab === 'regulatory' && <Regulatory />}
    </div>
  )
}

function Vision() {
  const { p, locale } = useT()
  const ar = locale === 'ar'
  const shift = useApp((s) => s.projectShift)
  const setShift = useApp((s) => s.setProjectShift)
  const proj = useMemo(() => nationalProjection(), [])
  const cap = useMemo(() => nationalCapacity(shift), [shift])
  const target = PUBLISHED.targets2030.passengersM
  const data = proj.years.map((y) => ({
    year: y.year,
    actual: y.actual !== undefined ? y.actual / 1e6 : undefined,
    p50: y.p50 !== undefined ? y.p50 / 1e6 : undefined,
    band: y.p10 !== undefined ? [y.p10 / 1e6, y.p90! / 1e6] : undefined,
    capacity: cap.find((c) => c.year === y.year)?.capacity !== undefined ? cap.find((c) => c.year === y.year)!.capacity / 1e6 : undefined,
  }))
  const c30 = cap.find((c) => c.year === 2030)!
  const destNow = PUBLISHED.results2025.intlDestinations
  return (
    <div className="space-y-5" data-testid="tab-vision">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {[
          { label: L('2030 passenger target', 'مستهدف المسافرين 2030'), value: `${target}M`, kind: 'published' as const },
          { label: L('Projected 2030 (P50)', 'المتوقع 2030 (P50)'), value: `${(proj.p50_2030 / 1e6).toFixed(0)}M`, kind: 'synthetic' as const },
          { label: L('Capacity pipeline 2030', 'الطاقة المخططة 2030'), value: `${(c30.capacity / 1e6).toFixed(0)}M`, kind: 'synthetic' as const },
          { label: L('International destinations 2025 → target', 'الوجهات الدولية 2025 ← المستهدف'), value: `${destNow} → ${PUBLISHED.targets2030.destinations}`, kind: 'published' as const },
        ].map((k) => (
          <div key={k.label.en} className="card px-5 py-4">
            <div className="flex items-center justify-between">
              <div className="num text-[1.9rem] font-semibold text-se-navy">{k.value}</div>
              <SourceTag kind={k.kind} />
            </div>
            <div className="mt-1 text-[0.88rem]">{p(k.label)}</div>
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card title={p(L('Annual passengers: actual, projection and target (millions)', 'المسافرون سنوياً: الفعلي والتوقع والمستهدف (مليون)'))}>
          <div className="h-[22rem]" dir="ltr" data-testid="vision-chart">
            <ResponsiveContainer>
              <ComposedChart data={data} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#EEF1F6" vertical={false} />
                <XAxis dataKey="year" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={40} />
                <Tooltip formatter={(v) => (Array.isArray(v) ? v.map((x) => Number(x).toFixed(0)).join(' – ') : Number(v).toFixed(1))} />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Area dataKey="band" name="P10–P90" stroke="none" fill="var(--color-se-pale)" />
                <Bar dataKey="actual" name={ar ? 'فعلي (2025 منشور)' : 'Actual (2025 published)'} fill="var(--color-se-blue)" radius={[4, 4, 0, 0]} />
                <Line dataKey="p50" name={ar ? 'التوقع' : 'Projection'} stroke="var(--color-se-blue)" strokeDasharray="5 4" strokeWidth={2} />
                <Line dataKey="capacity" name={ar ? 'الطاقة' : 'Capacity'} stroke="#C9A227" strokeWidth={2} dot={false} />
                <ReferenceLine y={target} stroke="#D92D20" strokeDasharray="6 4" label={{ value: ar ? `المستهدف ${target}` : `Target ${target}M`, fontSize: 10, fill: '#D92D20', position: 'insideTopLeft' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <p className="mt-2 text-[0.84rem] text-[#33476E]" data-testid="vision-gap">
            {ar
              ? `على المسار الحالي تصل المملكة إلى نحو ${(proj.p50_2030 / 1e6).toFixed(0)} مليون مسافر في 2030، أي ${((proj.p50_2030 / 1e6 / target) * 100).toFixed(0)}% من المستهدف. يتطلب المستهدف نمواً سنوياً ${(proj.requiredCagr * 100).toFixed(1)}% من 2026.`
              : `On the current path the Kingdom reaches about ${(proj.p50_2030 / 1e6).toFixed(0)}M passengers in 2030, ${((proj.p50_2030 / 1e6 / target) * 100).toFixed(0)}% of the target. The target needs ${(proj.requiredCagr * 100).toFixed(1)}% a year from 2026.`}
          </p>
        </Card>
        <Card title={p(L('Capacity programmes: accelerate by a year', 'برامج الطاقة: التسريع بسنة'))}>
          <ul className="space-y-2" data-testid="projects">
            {PROJECTS.map((pr) => {
              const on = (shift[pr.id] ?? 0) < 0
              return (
                <li key={pr.id} className="flex items-start gap-3 text-[0.84rem]">
                  <input
                    type="checkbox"
                    disabled={!pr.maxAccelerationYears}
                    checked={on}
                    onChange={(e) => setShift({ ...shift, [pr.id]: e.target.checked ? -pr.maxAccelerationYears : 0 })}
                    className="mt-1"
                    aria-label={p(pr.name)}
                    data-testid={`accelerate-${pr.id}`}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-medium">{p(pr.name)}</div>
                    <div className="text-[0.74rem] text-muted">
                      +{pr.addsCapacityM}M · {on ? pr.plannedYear - pr.maxAccelerationYears : pr.plannedYear} · SAR {pr.capexSarB}B · {p(orgById(pr.owner).short)}
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
          <div className="mt-3 rounded-xl bg-se-surface px-3 py-2 text-[0.82rem]" data-testid="spill">
            {ar ? 'مسافرون لا تستوعبهم الطاقة' : 'Passengers capacity cannot serve'}:{' '}
            {cap.map((c) => (
              <span key={c.year} className="num me-2">
                {c.year} <strong>{(c.spilled / 1e6).toFixed(1)}M</strong>
              </span>
            ))}
          </div>
        </Card>
      </div>
      <Card title={p(L('Connectivity: under-served markets with a demand signal', 'الربط: أسواق غير مخدومة بما يكفي ولديها طلب'))}>
        <div className="flex flex-wrap gap-2" data-testid="destinations">
          {DESTINATIONS.filter((d) => d.opportunity).map((d) => (
            <span key={d.id} className="chip bg-se-pale text-se-blue">
              {p(d.city)} · {p(d.country)}
            </span>
          ))}
        </div>
      </Card>
    </div>
  )
}

function Cargo() {
  const { p, locale } = useT()
  const ar = locale === 'ar'
  const [lv, setLv] = useState<CargoLevers>({ demandPct: 15, shiftsPct: 0, preclearancePct: 0, rerouteDmmPct: 0 })
  const sc = useMemo(() => cargoScenario(lv), [lv])
  const proj = useMemo(() => cargoProjection(), [])
  const sliders: { k: keyof CargoLevers; label: Bilingual; max: number }[] = [
    { k: 'demandPct', label: L('Cargo demand growth', 'نمو الطلب على الشحن'), max: 40 },
    { k: 'shiftsPct', label: L('Extra handling shifts (RUH, JED)', 'نوبات مناولة إضافية (الرياض، جدة)'), max: 30 },
    { k: 'preclearancePct', label: L('Digital pre-clearance', 'التخليص المسبق الرقمي'), max: 50 },
    { k: 'rerouteDmmPct', label: L('Route Riyadh growth via Dammam', 'توجيه نمو الرياض عبر الدمام'), max: 60 },
  ]
  return (
    <div className="grid gap-5 xl:grid-cols-2" data-testid="tab-cargo">
      <Card title={p(L('Air cargo to 2030 (million tonnes)', 'الشحن الجوي حتى 2030 (مليون طن)'))}>
        <div className="h-[18rem]" dir="ltr">
          <ResponsiveContainer>
            <ComposedChart data={proj.years.map((y) => ({ year: y.year, actual: y.actual !== undefined ? y.actual / 1e6 : undefined, p50: y.p50 !== undefined ? y.p50 / 1e6 : undefined }))} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
              <CartesianGrid stroke="#EEF1F6" vertical={false} />
              <XAxis dataKey="year" tick={{ fontSize: 11 }} />
              <YAxis tick={{ fontSize: 11 }} width={36} />
              <Tooltip formatter={(v) => Number(v).toFixed(2)} />
              <Bar dataKey="actual" name={ar ? 'فعلي' : 'Actual'} fill="#C46A00" radius={[4, 4, 0, 0]} />
              <Line dataKey="p50" name={ar ? 'التوقع' : 'Projection'} stroke="#C46A00" strokeDasharray="5 4" strokeWidth={2} />
              <ReferenceLine y={PUBLISHED.targets2030.cargoMt} stroke="#D92D20" strokeDasharray="6 4" label={{ value: ar ? 'المستهدف' : 'Target', fontSize: 10, fill: '#D92D20', position: 'insideTopLeft' }} />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
        <p className="mt-2 text-[0.84rem]" data-testid="cargo-gap">
          {ar
            ? `المتوقع ${(proj.p50_2030 / 1e6).toFixed(2)} مليون طن في 2030 مقابل مستهدف ${PUBLISHED.targets2030.cargoMt} (منشور). يتطلب ذلك ${(proj.requiredCagr * 100).toFixed(0)}% نمواً سنوياً.`
            : `Projected ${(proj.p50_2030 / 1e6).toFixed(2)}Mt in 2030 against the published ${PUBLISHED.targets2030.cargoMt}Mt target, which needs ${(proj.requiredCagr * 100).toFixed(0)}% a year.`}
        </p>
      </Card>
      <Card title={p(L('Hub scenario: where cargo growth breaks first', 'سيناريو المحاور: أين ينكسر نمو الشحن أولاً'))}>
        <div className="space-y-2">
          {sliders.map((s) => (
            <label key={s.k} className="block text-[0.82rem]">
              <div className="flex justify-between">
                <span>{p(s.label)}</span>
                <span className="num font-semibold">{lv[s.k]}%</span>
              </div>
              <input type="range" min={0} max={s.max} step={5} value={lv[s.k]} onChange={(e) => setLv({ ...lv, [s.k]: Number(e.target.value) })} className="w-full accent-se-blue" dir="ltr" data-testid={`cargo-${s.k}`} />
            </label>
          ))}
        </div>
        <table className="mt-3 w-full text-[0.82rem]" data-testid="cargo-hubs">
          <thead className="text-[0.72rem] text-muted">
            <tr className="border-b border-se-line">
              <th className="py-1.5 text-start font-medium">{ar ? 'المحور' : 'Hub'}</th>
              <th className="py-1.5 text-end font-medium">{ar ? 'الاستخدام' : 'Utilisation'}</th>
              <th className="py-1.5 text-start font-medium ps-3">{ar ? 'القيد' : 'Constraint'}</th>
            </tr>
          </thead>
          <tbody>
            {sc.hubs.map((h) => (
              <tr key={h.airportId} className="border-b border-se-line/70">
                <td className="py-1.5 font-semibold">{h.airportId}</td>
                <td className="num py-1.5 text-end font-semibold" style={{ color: h.util > 1 ? '#D92D20' : h.util > 0.85 ? '#E08A00' : '#0E8A66' }}>
                  {Math.round(h.util * 100)}%
                </td>
                <td className="py-1.5 ps-3 text-muted">{p(CARGO_HUBS.find((x) => x.airportId === h.airportId)!.bottleneck)}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 text-[0.78rem] text-muted">SAR {sc.costSarM}M · {ar ? 'تكلفة تقديرية' : 'indicative cost'}</div>
      </Card>
    </div>
  )
}

function Experience() {
  const { p, locale } = useT()
  const ar = locale === 'ar'
  const rows = [...EXPERIENCE].sort((a, b) => terminalScore(b) - journeyIndex(b) - (terminalScore(a) - journeyIndex(a)))
  return (
    <div className="grid gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]" data-testid="tab-px">
      <Card title={p(L('Looks fine in the terminal, poor end to end', 'جيد داخل الصالة، ضعيف في الرحلة كاملة'))}>
        <div className="overflow-x-auto">
          <table className="w-full text-[0.82rem]" data-testid="px-table">
            <thead className="text-[0.7rem] text-muted">
              <tr className="border-b border-se-line">
                <th className="py-1.5 text-start font-medium">{ar ? 'المطار' : 'Airport'}</th>
                {STAGES.map((s) => (
                  <th key={s} className="py-1.5 text-center font-medium">
                    {p(STAGE_LABEL[s])}
                  </th>
                ))}
                <th className="py-1.5 text-end font-medium">{ar ? 'الصالة' : 'Terminal'}</th>
                <th className="py-1.5 text-end font-medium">{ar ? 'الرحلة' : 'Journey'}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.airportId} className="border-b border-se-line/70" data-testid={`px-row-${r.airportId}`}>
                  <td className="py-1.5 font-semibold">{r.airportId}</td>
                  {STAGES.map((s) => {
                    const v = r.stages[s]
                    return (
                      <td key={s} className="num py-1.5 text-center" style={{ background: v < 3.2 ? '#FDE8E6' : v < 3.8 ? '#FDF3DC' : '#E3F7F0' }}>
                        {v.toFixed(1)}
                      </td>
                    )
                  })}
                  <td className="num py-1.5 text-end font-semibold">{terminalScore(r).toFixed(1)}</td>
                  <td className="num py-1.5 text-end font-semibold" style={{ color: journeyIndex(r) < 3.5 ? '#D92D20' : undefined }}>
                    {journeyIndex(r).toFixed(1)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[0.82rem] text-[#33476E]">
          {ar
            ? `${airportById(rows[0].airportId)!.name.ar}: تقييم الصالة ${terminalScore(rows[0]).toFixed(1)} لكن مؤشر الرحلة ${journeyIndex(rows[0]).toFixed(1)}. أضعف مرحلة: ${p(rows[0].topIssue)}.`
            : `${airportById(rows[0].airportId)!.name.en}: terminal score ${terminalScore(rows[0]).toFixed(1)} but journey index ${journeyIndex(rows[0]).toFixed(1)}. Weakest point: ${p(rows[0].topIssue)}.`}
        </p>
      </Card>
      <Card title={p(L('Complaints, last 90 days', 'الشكاوى، آخر 90 يوماً'))}>
        <div className="h-[18rem]" dir="ltr">
          <ResponsiveContainer>
            <BarChart data={COMPLAINT_CATEGORIES.map((c) => ({ name: p(c.label), count: c.count90d }))} layout="vertical" margin={{ left: 10, right: 12 }}>
              <XAxis type="number" tick={{ fontSize: 10 }} />
              <YAxis type="category" dataKey="name" tick={{ fontSize: 10 }} width={120} />
              <Tooltip />
              <Bar dataKey="count" fill="var(--color-se-blue)" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>
    </div>
  )
}

function Resilience() {
  const { p, locale } = useT()
  const ar = locale === 'ar'
  const hubs = ['JED', 'RUH', 'DMM', 'MED']
  const rad = (d: number) => (d * Math.PI) / 180
  const km = (a: [number, number], b: [number, number]) => 6371 * Math.acos(Math.min(1, Math.sin(rad(a[1])) * Math.sin(rad(b[1])) + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.cos(rad(a[0] - b[0]))))
  return (
    <div className="grid gap-5 xl:grid-cols-2" data-testid="tab-resilience">
      <Card title={p(L('If a hub loses capacity: spare capacity within 450 km today', 'إذا فقد محور طاقته: الطاقة الفائضة ضمن 450 كم اليوم'))}>
        <ul className="space-y-3 text-[0.84rem]">
          {hubs.map((id) => {
            const h = airportById(id)!
            const alts = AIRPORTS.filter((a) => a.id !== id && km(a.coordinates, h.coordinates) <= 450)
              .map((a) => {
                const o = opsDay(a.id, SIM_TODAY)!
                return { a, spare: Math.max(0, o.capacity - o.pax) }
              })
              .sort((x, y) => y.spare - x.spare)
            const ho = opsDay(id, SIM_TODAY)!
            const total = alts.reduce((s, x) => s + x.spare, 0)
            return (
              <li key={id} data-testid={`resilience-${id}`}>
                <div className="flex justify-between font-semibold">
                  <span>{p(h.name)}</span>
                  <span className="num" style={{ color: total / ho.pax < 0.15 ? '#D92D20' : '#0E8A66' }}>
                    {Math.round((total / ho.pax) * 100)}%
                  </span>
                </div>
                <div className="text-[0.74rem] text-muted">{alts.slice(0, 4).map((x) => `${x.a.id} ${fmtInt(x.spare)}`).join(' · ') || (ar ? 'لا بدائل قريبة' : 'No nearby alternates')}</div>
              </li>
            )
          })}
        </ul>
        <p className="mt-2 text-[0.74rem] text-muted">{ar ? 'نسبة مسافري المحور اليومية التي تستوعبها المطارات القريبة.' : "Share of the hub's daily passengers that nearby airports could absorb."}</p>
      </Card>
      <Card title={p(L('Weather and disruption events', 'أحداث الطقس والاضطرابات'))}>
        <ul className="space-y-2 text-[0.84rem]">
          {WEATHER_EVENTS.map((w, i) => (
            <li key={i} className="flex justify-between gap-2">
              <span>
                <strong>{w.airportId}</strong> · {p(w.label)}
              </span>
              <span className="num text-muted">{w.date}</span>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  )
}

function Regulatory() {
  const { t, p, locale } = useT()
  const ar = locale === 'ar'
  return (
    <div className="space-y-4" data-testid="tab-regulatory">
      <div className="rounded-2xl border border-[#F2D49B] bg-sev-amber-soft px-4 py-3 text-[0.86rem] text-[#7a4d00]" data-testid="not-determination">
        {t('recommendationNotDetermination')}{' '}
        {ar ? 'يقترح النظام أولويات التفتيش فقط. لا يصدر غرامات أو قرارات امتثال؛ تبقى هذه للمختصين في الهيئة وفق الإجراءات النظامية.' : 'The system only suggests inspection priorities. It issues no fines or compliance findings; those stay with GACA specialists under due process.'}
      </div>
      <Card title={p(L('Suggested inspection priority (anonymised operators)', 'أولوية التفتيش المقترحة (مشغلون مجهولو الهوية)'))}>
        <table className="w-full text-[0.84rem]" data-testid="operators">
          <thead className="text-[0.72rem] text-muted">
            <tr className="border-b border-se-line">
              <th className="py-1.5 text-start font-medium">{ar ? 'المشغل' : 'Operator'}</th>
              <th className="py-1.5 text-end font-medium">{ar ? 'الأولوية' : 'Priority'}</th>
              <th className="py-1.5 text-end font-medium">{ar ? 'الانتظام' : 'On time'}</th>
              <th className="py-1.5 text-end font-medium">{ar ? 'شكاوى/100 ألف' : 'Complaints/100k'}</th>
              <th className="py-1.5 text-end font-medium">{ar ? 'التعويض' : 'Compensation'}</th>
              <th className="py-1.5 text-start font-medium ps-3">{ar ? 'حالات متكررة' : 'Recurring anomalies'}</th>
            </tr>
          </thead>
          <tbody>
            {rankedOperators().map((o) => (
              <tr key={o.id} className="border-b border-se-line/70">
                <td className="py-1.5 font-semibold">{p(o.name)}</td>
                <td className="num py-1.5 text-end font-semibold" style={{ color: o.priority.score >= 40 ? '#D92D20' : o.priority.score >= 15 ? '#E08A00' : '#0E8A66' }}>
                  {o.priority.score}
                </td>
                <td className="num py-1.5 text-end">{Math.round(o.otp * 100)}%</td>
                <td className="num py-1.5 text-end">{o.complaintsPer100k}</td>
                <td className="num py-1.5 text-end">{Math.round(o.compensationCompliance * 100)}%</td>
                <td className="py-1.5 ps-3 text-[0.78rem] text-muted">{o.anomalies.map((a) => p(a)).join(' · ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  )
}
