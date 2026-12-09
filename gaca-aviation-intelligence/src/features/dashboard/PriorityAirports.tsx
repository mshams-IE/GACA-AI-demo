import { ArrowUpRight } from 'lucide-react'
import { airportById, orgById } from '../../data/aviation/master'
import { conventionalRanking, riskBand, riskRanking } from '../../domain/models/risk'
import { fmtInt, useT } from '../../app/i18n'
import { useApp } from '../../app/store'
import { BandChip } from '../shared/ui'

/** AI ranking by predicted risk, next to the rank today's delay report gives each airport. */
export function PriorityAirports({ limit = 5 }: { limit?: number }) {
  const { p, locale } = useT()
  const ar = locale === 'ar'
  const openAirport = useApp((s) => s.openAirport)
  const conv = conventionalRanking().map((r) => r.airportId)
  return (
    <ul className="space-y-2" data-testid="priority-airports">
      {riskRanking()
        .slice(0, limit)
        .map((r, i) => {
          const a = airportById(r.airportId)!
          const top = [...r.contributions].sort((x, y) => y.points - x.points)[0]
          return (
            <li key={r.airportId}>
              <button type="button" onClick={() => openAirport(r.airportId)} className="w-full rounded-2xl border border-se-line bg-white px-4 py-3 text-start hover:border-se-blue" data-testid={`priority-${r.airportId}`}>
                <div className="flex items-center justify-between gap-2">
                  <div className="font-semibold text-se-navy">
                    <span className="num me-1.5 text-muted">{i + 1}</span>
                    {p(a.name)}
                  </div>
                  <BandChip band={riskBand(r.score)} score={r.score} />
                </div>
                <div className="mt-1 text-[0.8rem] text-muted">{p(top.detail)}</div>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[0.72rem]">
                  <span className="text-muted">
                    {ar ? `ترتيبه في تقرير التأخير: ${conv.indexOf(r.airportId) + 1} · ${fmtInt(r.todayDelayed)} متأخرة` : `Delay-report rank ${conv.indexOf(r.airportId) + 1} · ${fmtInt(r.todayDelayed)} delayed`}
                  </span>
                  {r.entities.map((e) => (
                    <span key={e} className="chip !py-0 !text-[0.66rem]" style={{ background: `color-mix(in srgb, ${orgById(e).color} 12%, transparent)`, color: orgById(e).color }}>
                      {p(orgById(e).short)}
                    </span>
                  ))}
                  <ArrowUpRight size={13} className="ms-auto text-muted" />
                </div>
              </button>
            </li>
          )
        })}
    </ul>
  )
}
