import { ArrowDown, ArrowUp } from 'lucide-react'
import { useMemo, useState } from 'react'
import { airportById } from '../../data/aviation/master'
import { opsOn } from '../../data/aviation/operations'
import { HAJJ_DATES } from '../../domain/models/hajjModel'
import { formatShortDate, formatTime } from '../../domain/time'
import type { AirportDay, Bilingual } from '../../domain/types'
import { fmtInt, useT } from '../../app/i18n'
import { clockDay, useApp, type View } from '../../app/store'

const L = (en: string, ar: string): Bilingual => ({ en, ar })

/** Today's conventional operational report: what happened today, airport by airport. */
export function useReportDay() {
  const clockMs = useApp((s) => s.clockMs)
  const day = Math.min(HAJJ_DATES.length - 1, clockDay(clockMs))
  return useMemo(() => {
    const date = HAJJ_DATES[day]
    const rows = opsOn(date)
    const sum = (k: keyof AirportDay) => rows.reduce((s, o) => s + (o[k] as number), 0)
    const flights = sum('scheduledFlights')
    const departures = sum('departures')
    const delayed = sum('delayedDepartures')
    const otp = rows.reduce((s, o) => s + o.otp * o.scheduledFlights, 0) / flights
    return { date, day, rows, flights, delayed, cancellations: sum('cancellations'), pax: sum('pax'), otp, departures }
  }, [day])
}

export function useReportDates() {
  const { locale } = useT()
  const clockMs = useApp((s) => s.clockMs)
  return { today: formatShortDate(clockMs, locale), time: formatTime(clockMs, locale) }
}

export function ViewSwitch() {
  const { p } = useT()
  const view = useApp((s) => s.view)
  const setView = useApp((s) => s.setView)
  const opts: { value: View; label: Bilingual }[] = [
    { value: 'report', label: L("Today's report", 'التقرير الحالي') },
    { value: 'experts', label: L('With Digital Experts', 'مع الخبراء الرقميين') },
  ]
  return (
    <div className="seg hidden !text-[0.72rem] md:flex" role="group" aria-label={p(L('View', 'العرض'))}>
      {opts.map((o) => (
        <button key={o.value} type="button" className="whitespace-nowrap" aria-pressed={view === o.value} onClick={() => setView(o.value)} data-testid={`view-${o.value}`}>
          {p(o.label)}
        </button>
      ))}
    </div>
  )
}

export function ReportKpis({ compact = false }: { compact?: boolean }) {
  const { p } = useT()
  const r = useReportDay()
  const d = useReportDates()
  const note = L(`${d.today} to ${d.time}`, `${d.today} حتى ${d.time}`)
  const tiles = [
    { id: 'flights', label: L('Flights today', 'رحلات اليوم'), value: fmtInt(r.flights) },
    { id: 'delayed', label: L('Delayed departures', 'المغادرة المتأخرة'), value: fmtInt(r.delayed) },
    { id: 'cancellations', label: L('Cancellations', 'الإلغاءات'), value: fmtInt(r.cancellations) },
    { id: 'otp', label: L('On-time performance', 'الالتزام بالمواعيد'), value: `${Math.round(r.otp * 100)}%` },
  ]
  return (
    <div className={`grid ${compact ? 'grid-cols-2 gap-2' : 'gap-4 sm:grid-cols-2 xl:grid-cols-4'}`} data-testid="report-kpis">
      {tiles.map((x) => (
        <div key={x.id} className={compact ? 'rounded-2xl bg-se-surface px-3 py-2.5' : 'card px-5 py-4'} data-testid={`report-kpi-${x.id}`}>
          <div className={`num font-semibold tracking-tight text-se-navy ${compact ? 'text-[1.3rem]' : 'text-[2.1rem]'}`}>{x.value}</div>
          <div className={`${compact ? 'text-[0.72rem]' : 'text-[0.95rem] font-medium text-ink'} leading-tight`}>{p(x.label)}</div>
          {!compact && <div className="mt-0.5 text-[0.78rem] text-muted">{p(note)}</div>}
        </div>
      ))}
    </div>
  )
}

type SortKey = 'delayedDepartures' | 'scheduledFlights' | 'cancellations' | 'otp' | 'pax'

/** The airport table a duty officer would circulate today: sorted by delays, so Riyadh tops it. */
export function ReportTable({ limit }: { limit?: number }) {
  const { p, locale } = useT()
  const r = useReportDay()
  const openAirport = useApp((s) => s.openAirport)
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'delayedDepartures', desc: true })
  const rows = [...r.rows].sort((a, b) => (sort.desc ? -1 : 1) * ((a[sort.key] as number) - (b[sort.key] as number))).slice(0, limit)
  const ar = locale === 'ar'
  const cols: { key: SortKey; label: Bilingual }[] = [
    { key: 'scheduledFlights', label: L('Flights', 'الرحلات') },
    { key: 'delayedDepartures', label: L('Delayed', 'متأخرة') },
    { key: 'cancellations', label: L('Cancelled', 'ملغاة') },
    { key: 'otp', label: L('On time', 'في الموعد') },
    { key: 'pax', label: L('Passengers', 'المسافرون') },
  ]
  return (
    <table className="w-full text-[0.86rem]" data-testid="report-table">
      <thead className="sticky top-0 bg-white text-[0.74rem] text-muted">
        <tr className="border-b border-se-line">
          <th className="py-2 text-start font-medium">{ar ? 'المطار' : 'Airport'}</th>
          {cols.map((c) => (
            <th key={c.key} className="py-2 text-end font-medium">
              <button type="button" className="inline-flex items-center gap-0.5 hover:text-se-blue" onClick={() => setSort((s) => ({ key: c.key, desc: s.key === c.key ? !s.desc : true }))}>
                {p(c.label)}
                {sort.key === c.key && (sort.desc ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}
              </button>
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((o) => {
          const a = airportById(o.airportId)!
          return (
            <tr key={o.airportId} className="cursor-pointer border-b border-se-line/70 hover:bg-se-surface" onClick={() => openAirport(o.airportId)} data-testid={`report-row-${o.airportId}`}>
              <td className="py-2">
                <span className="font-semibold text-se-navy">{a.id}</span> <span className="text-muted">{p(a.city)}</span>
              </td>
              <td className="num py-2 text-end">{fmtInt(o.scheduledFlights)}</td>
              <td className="num py-2 text-end font-semibold">{fmtInt(o.delayedDepartures)}</td>
              <td className="num py-2 text-end">{fmtInt(o.cancellations)}</td>
              <td className="num py-2 text-end">{Math.round(o.otp * 100)}%</td>
              <td className="num py-2 text-end">{fmtInt(o.pax)}</td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}
