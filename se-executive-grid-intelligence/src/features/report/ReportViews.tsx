import { MessageCircleQuestion } from 'lucide-react'
import { Fragment } from 'react'
import { TODAY, YESTERDAY, causeMix, departmentPlace, kingdomPlace, officePlace, opDay, rankedOffices, type Place } from '../../data/synthetic/day'
import { OP_CAUSE_LABEL } from '../../data/synthetic/events'
import { DEPARTMENTS, OFFICES, REGIONS, placeName } from '../../data/synthetic/org'
import { dayStartMs } from '../../domain/history'
import { formatShortDate, formatTime } from '../../domain/time'
import type { Bilingual } from '../../domain/types'
import { askExpert } from '../../app/controllers'
import { fmtInt, useT } from '../../app/i18n'
import { useApp, type View } from '../../app/store'

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export const useOpDay = () => opDay(useApp((s) => Math.floor(s.clockMs / 60_000) * 60_000))

export function useReportDates() {
  const { locale } = useT()
  const clockMs = useApp((s) => s.clockMs)
  return {
    yesterday: formatShortDate(dayStartMs(clockMs, 1), locale),
    today: formatShortDate(dayStartMs(clockMs, 0), locale),
    time: formatTime(clockMs, locale),
  }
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
  const D = useOpDay()
  const d = useReportDates()
  const y = kingdomPlace(D, YESTERDAY).tally
  const t = kingdomPlace(D, TODAY).tally
  const tiles = [
    { id: 'today', label: L('Outages today', 'انقطاعات اليوم'), value: t.outages, note: L(`${d.today} to ${d.time}`, `${d.today} حتى ${d.time}`) },
    { id: 'yesterday', label: L('Outages yesterday', 'انقطاعات أمس'), value: y.outages, note: L(d.yesterday, d.yesterday) },
    { id: 'substations', label: L('Substations, today', 'المحطات، اليوم'), value: t.substations, note: L('with at least one outage', 'بها انقطاع واحد على الأقل') },
    { id: 'feeders', label: L('Feeders, today', 'المغذيات، اليوم'), value: t.feeders, note: L('with at least one outage', 'بها انقطاع واحد على الأقل') },
  ]
  const shown = compact ? tiles.filter((x) => x.id !== 'substations') : tiles
  return (
    <div className={`grid ${compact ? 'grid-cols-3 gap-2' : 'gap-4 sm:grid-cols-2 xl:grid-cols-4'}`} data-testid="report-kpis">
      {shown.map((x) => (
        <div key={x.id} className={compact ? 'rounded-2xl bg-se-surface px-3 py-2.5' : 'card px-5 py-4'} data-testid={`report-kpi-${x.id}`}>
          <div className={`num font-semibold tracking-tight text-se-navy ${compact ? 'text-[1.3rem]' : 'text-[2.1rem]'}`}>{fmtInt(x.value)}</div>
          <div className={`${compact ? 'text-[0.72rem]' : 'text-[0.95rem] font-medium text-ink'} leading-tight`}>{p(x.label)}</div>
          {!compact && <div className="mt-0.5 text-[0.78rem] text-muted">{p(x.note)}</div>}
        </div>
      ))}
    </div>
  )
}

function Cells({ y, t, strong }: { y: Place; t: Place; strong?: boolean }) {
  const c = `num px-2 py-1.5 text-end ${strong ? 'font-semibold' : ''}`
  return (
    <>
      <td className={`${c} border-s border-se-line`}>{fmtInt(y.tally.outages)}</td>
      <td className={c}>{fmtInt(y.tally.substations)}</td>
      <td className={c}>{fmtInt(y.tally.feeders)}</td>
      <td className={`${c} border-s border-se-line`}>{fmtInt(t.tally.outages)}</td>
      <td className={c}>{fmtInt(t.tally.substations)}</td>
      <td className={c}>{fmtInt(t.tally.feeders)}</td>
    </>
  )
}

/** Outages, substations and feeders per office for yesterday and today, in organisation order, as the daily report shows them. */
export function ReportTable({ compact = false }: { compact?: boolean }) {
  const { p } = useT()
  const D = useOpDay()
  const d = useReportDates()
  const head = (x: Bilingual) => <th className="px-2 py-1.5 text-end font-medium">{p(x)}</th>
  const groups = REGIONS.map((region) => ({
    region,
    departments: DEPARTMENTS.filter((dep) => OFFICES.some((o) => o.department === dep && o.region === region))
      .map((dep) => ({
        dep,
        rows: OFFICES.filter((o) => o.department === dep)
          .map((o) => ({ o, y: officePlace(D, YESTERDAY, o.id), t: officePlace(D, TODAY, o.id) }))
          .filter((r) => r.y.tally.outages || r.t.tally.outages),
      }))
      .filter((g) => g.rows.length),
  }))
  return (
    <div className={`scroll-thin overflow-auto ${compact ? 'max-h-[26rem]' : ''}`} data-testid="report-table">
      <table className="w-full border-collapse text-[0.82rem]">
        <thead className="sticky top-0 bg-white text-[0.72rem] text-muted">
          <tr>
            <th rowSpan={2} className="px-2 py-1.5 text-start font-medium">
              {p(L('Department / office', 'الإدارة / المكتب'))}
            </th>
            <th colSpan={3} className="num border-s border-se-line px-2 pt-1.5 text-center font-semibold text-ink">
              {p(L(`Yesterday · ${d.yesterday}`, `أمس · ${d.yesterday}`))}
            </th>
            <th colSpan={3} className="num border-s border-se-line px-2 pt-1.5 text-center font-semibold text-ink">
              {p(L(`Today · to ${d.time}`, `اليوم · حتى ${d.time}`))}
            </th>
          </tr>
          <tr className="border-b border-se-line">
            {[0, 1].map((i) => (
              <Fragment key={i}>
                {head(L('Outages', 'الانقطاعات'))}
                {head(L('Substations', 'المحطات'))}
                {head(L('Feeders', 'المغذيات'))}
              </Fragment>
            ))}
          </tr>
        </thead>
        <tbody>
          {groups.map((g) => (
            <Fragment key={g.region}>
              <tr className="bg-se-pale/60">
                <td colSpan={7} className="px-2 py-1.5 text-[0.75rem] font-semibold uppercase tracking-wide text-se-navy">
                  {p(placeName(g.region))}
                </td>
              </tr>
              {g.departments.map(({ dep, rows }) => (
                <Fragment key={dep}>
                  <tr className="border-t border-se-line bg-se-surface" data-testid="report-dept" data-department={dep}>
                    <td className="px-2 py-1.5 font-semibold">{p(placeName(dep))}</td>
                    <Cells y={departmentPlace(D, YESTERDAY, dep)} t={departmentPlace(D, TODAY, dep)} strong />
                  </tr>
                  {!compact &&
                    rows.map(({ o, y, t }) => (
                      <tr key={o.id} className="border-t border-se-line/60" data-testid="report-row" data-office={o.office}>
                        <td className="px-2 py-1.5 ps-5">{p(placeName(o.office))}</td>
                        <Cells y={y} t={t} />
                      </tr>
                    ))}
                </Fragment>
              ))}
            </Fragment>
          ))}
          <tr className="border-t-2 border-se-navy/30 font-semibold" data-testid="report-total">
            <td className="px-2 py-2">{p(L('Total', 'الإجمالي'))}</td>
            <Cells y={kingdomPlace(D, YESTERDAY)} t={kingdomPlace(D, TODAY)} strong />
          </tr>
        </tbody>
      </table>
    </div>
  )
}

/** The offices the experts would look at first: today's outages read with their customers and causes. */
export function OfficeWatch({ limit = 6 }: { limit?: number }) {
  const { p } = useT()
  const D = useOpDay()
  const list = rankedOffices(D, TODAY, 'minutes').slice(0, limit)
  const byCount = rankedOffices(D, TODAY)[0]
  return (
    <div data-testid="office-watch">
      <p className="mb-2 text-[0.8rem] text-muted">
        {p(
          L(
            `Ranked by customer-minutes today. By count alone, ${byCount?.name.en ?? ''} leads.`,
            `مرتبة حسب دقائق انقطاع العملاء اليوم. ولو رُتبت حسب العدد وحده لتصدر ${byCount?.name.ar ?? ''}.`,
          ),
        )}
      </p>
      <div className="grid gap-2 md:grid-cols-2 xl:grid-cols-3">
        {list.map((o, i) => {
          const cause = causeMix(o.events)[0]
          return (
            <button
              key={o.key}
              type="button"
              onClick={() => void askExpert(p(L(`Tell me about ${o.name.en}`, `أخبرني عن ${o.name.ar}`)))}
              className="group flex items-start gap-3 rounded-2xl border border-se-line bg-white px-3 py-2.5 text-start hover:border-se-blue"
              data-testid="office-watch-row"
              data-office={o.key}
            >
              <span className="num mt-0.5 w-5 shrink-0 text-center text-[0.8rem] font-semibold text-muted">{i + 1}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold text-se-navy">{p(o.name)}</span>
                <span className="block truncate text-[0.72rem] text-muted">
                  {p(placeName(o.offices[0].department))}
                  {cause ? ` · ${p(OP_CAUSE_LABEL[cause.cause])}` : ''}
                </span>
                <span className="num mt-1 block text-[0.78rem]">
                  {fmtInt(o.tally.outages)} {p(o.tally.outages === 1 ? L('outage', 'انقطاع') : L('outages', 'انقطاعات'))} · {fmtInt(o.tally.customers)} {p(L('customers', 'عميل'))}
                  {o.tally.customersOff ? <span className="font-semibold text-sev-red"> · {fmtInt(o.tally.customersOff)} {p(L('still off', 'دون كهرباء'))}</span> : null}
                </span>
              </span>
              <MessageCircleQuestion size={15} className="mt-1 shrink-0 text-muted group-hover:text-se-blue" />
            </button>
          )
        })}
      </div>
    </div>
  )
}
