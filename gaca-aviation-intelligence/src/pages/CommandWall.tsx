import { Pause, Play, Radio, Route, X } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { BrandLogo } from '../app/TopBar'
import { airportById } from '../data/aviation/master'
import { storyFacts } from '../domain/facts'
import { formatDate, formatTime } from '../domain/time'
import { riskRanking } from '../domain/models/risk'
import type { Bilingual } from '../domain/types'
import { PriorityAirports } from '../features/dashboard/PriorityAirports'
import { AviationMap } from '../features/map/AviationMap'
import { CountUp } from '../features/shared/CountUp'
import { fmtInt, useT } from '../app/i18n'
import { clockHour, useApp } from '../app/store'
import { useReportDay } from '../features/report/ReportViews'
import { dayLabel } from '../domain/dates'

const TOUR_MS = 14_000

/** Tours the riskiest airports, returning to the Kingdom between stops. */
function useTour(on: boolean) {
  const stops = useMemo(() => [undefined, ...riskRanking().slice(0, 4).map((r) => r.airportId)], [])
  const [i, setI] = useState(0)
  useEffect(() => {
    if (!on) return
    const id = setInterval(() => setI((x) => x + 1), TOUR_MS)
    return () => clearInterval(id)
  }, [on])
  const stop = stops[i % stops.length]
  useEffect(() => {
    if (!on) return
    const s = useApp.getState()
    if (stop) s.selectAirport(stop)
    else s.backToKingdom()
  }, [stop, on])
  return on ? stop : undefined
}

function Ticker() {
  const { p, locale } = useT()
  const f = storyFacts()
  const L = (en: string, ar: string): Bilingual => ({ en, ar })
  const items: Bilingual[] = [
    L(`Jeddah processing waits forecast above 60 min in ${f.breachInHours} h`, `يتوقع تجاوز انتظار المعالجة في جدة 60 دقيقة خلال ${f.breachInHours} ساعة`),
    L(`Peak ${Math.round(f.peakUtil * 100)}% of declared capacity on ${dayLabel(f.peakDate).en}`, `الذروة ${Math.round(f.peakUtil * 100)}% من الطاقة المعلنة في ${dayLabel(f.peakDate).ar}`),
    L(`${airportById(f.reportTop.airportId)!.city.en}: ${f.reportTop.delayed} delayed departures after dust this morning`, `${airportById(f.reportTop.airportId)!.city.ar}: ${f.reportTop.delayed} مغادرة متأخرة بعد غبار الصباح`),
    L(`AI-optimised package meets both thresholds for SAR ${f.scenarios.optimized.costSarM}M`, `الحزمة المحسنة تفي بالحدين بتكلفة ${f.scenarios.optimized.costSarM} مليون ريال`),
    L(`2030: ${f.projected2030M.toFixed(0)}M passengers projected vs ${f.target2030M}M target`, `2030: ${f.projected2030M.toFixed(0)} مليون مسافر متوقع مقابل مستهدف ${f.target2030M} مليون`),
  ]
  const row = (copy: number) =>
    items.map((x, k) => (
      <span key={`${copy}-${k}`} className="inline-flex items-center gap-2 pe-12" aria-hidden={copy > 0 || undefined}>
        <span className="h-2 w-2 rounded-full bg-[var(--color-wall-accent)]" />
        <span className="text-white/85">{p(x)}</span>
      </span>
    ))
  return (
    <div className="overflow-hidden whitespace-nowrap border-t border-white/10 bg-black/25 py-3 text-[1rem]" data-testid="wall-ticker">
      <div className={`ticker inline-flex ${locale === 'ar' ? 'ticker-rtl' : ''}`}>
        {row(0)}
        {row(1)}
      </div>
    </div>
  )
}

export function CommandWall() {
  const { t, p, locale } = useT()
  const navigate = useNavigate()
  const f = storyFacts()
  const r = useReportDay()
  const clockMs = useApp((s) => s.clockMs)
  const playing = useApp((s) => s.clockPlaying)
  const setPlaying = useApp((s) => s.setClockPlaying)
  const [tour, setTour] = useState(true)
  const stop = useTour(tour)
  const ar = locale === 'ar'
  const exit = () => {
    useApp.getState().backToKingdom()
    navigate({ pathname: '/overview', search: window.location.hash.split('?')[1] ?? '' })
  }
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !useApp.getState().reportAirportId && exit()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const focus = stop ? airportById(stop) : undefined
  const toBreach = Math.max(0, f.breachInHours - (clockHour(clockMs) - 10))
  const tiles = [
    { k: ar ? 'ساعات حتى خرق جدة' : 'Hours to Jeddah breach', v: toBreach, sub: ar ? 'انتظار المعالجة فوق 60 دقيقة' : 'processing waits above 60 min', c: '#FF7A6E' },
    { k: ar ? 'مطارات بمخاطر مرتفعة' : 'Airports at elevated risk', v: f.elevatedAirports, sub: ar ? `الأعلى ${f.riskTop.airportId} · ${f.riskTop.score}` : `highest ${f.riskTop.airportId} · ${f.riskTop.score}`, c: '#FFB547' },
    { k: ar ? 'ذروة استخدام جدة' : 'Jeddah peak utilisation', v: Math.round(f.peakUtil * 100), suffix: '%', sub: dayLabel(f.peakDate)[ar ? 'ar' : 'en'], c: '#FFB547' },
    { k: ar ? 'مسافرو اليوم' : 'Passengers today', v: r.pax, sub: ar ? `${fmtInt(r.flights)} رحلة` : `${fmtInt(r.flights)} flights`, c: '#4FD1A5' },
  ]
  return (
    <div className="wall flex h-full flex-col overflow-hidden text-white" data-testid="command-wall">
      <header className="flex items-center gap-5 px-8 pb-4 pt-5">
        <div className="rounded-2xl bg-white px-3 py-2">
          <BrandLogo className="h-10 w-auto" wordmarkClassName="my-2.5 h-5 w-auto" />
        </div>
        <div className="me-auto min-w-0">
          <div className="text-[0.85rem] font-medium uppercase tracking-[0.18em] text-[var(--color-wall-accent)]">{ar ? 'مركز القيادة الوطني' : 'National command view'}</div>
          <h1 className="truncate text-[1.9rem] font-semibold leading-tight">{t('appTitle')}</h1>
        </div>
        {focus && (
          <div key={focus.id} className="fade-up hidden items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-[1rem] lg:flex" data-testid="wall-focus">
            <Radio size={16} className="text-[#FF7A6E]" />
            {p(focus.name)}
          </div>
        )}
        <div className="text-end">
          <div className="num text-[2.6rem] font-semibold leading-none tracking-tight">{formatTime(clockMs, locale, false)}</div>
          <div className="text-[0.82rem] text-white/60">
            {formatDate(clockMs, locale)} · {ar ? 'بتوقيت الرياض' : 'AST'}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button type="button" onClick={() => setPlaying(!playing)} className="wall-btn" aria-label={playing ? t('pause') : t('replay')} aria-pressed={playing} data-testid="wall-play">
            {playing ? <Pause size={18} /> : <Play size={18} />}
          </button>
          <button type="button" onClick={() => setTour(!tour)} className="wall-btn" aria-pressed={tour} aria-label={ar ? 'جولة تلقائية' : 'Auto tour'} title={ar ? 'جولة تلقائية' : 'Auto tour'} data-testid="wall-tour">
            <Route size={18} />
          </button>
          <button type="button" onClick={exit} className="wall-btn" aria-label={ar ? 'خروج' : 'Exit'} data-testid="wall-exit">
            <X size={18} />
          </button>
        </div>
      </header>

      <div className="grid grid-cols-4 gap-4 px-8">
        {tiles.map((x) => (
          <div key={x.k} className="rounded-2xl border border-white/10 bg-white/[0.06] px-5 py-4" data-testid="wall-kpi">
            <div className="text-[0.95rem] text-white/70">{x.k}</div>
            <div className="num mt-1 text-[3.4rem] font-semibold leading-none tracking-tight" style={{ color: x.c }}>
              <CountUp value={x.v} format={(n) => `${fmtInt(n)}${x.suffix ?? ''}`} />
            </div>
            <div className="mt-1.5 text-[0.88rem] text-white/60">{x.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_30rem] gap-4 px-8 py-4">
        <div className="min-h-0 overflow-hidden rounded-[22px] border border-white/10 text-ink shadow-2xl">
          <AviationMap />
        </div>
        <div className="flex min-h-0 flex-col gap-4">
          <div className="flex min-h-0 flex-1 flex-col rounded-[22px] bg-white p-4 text-ink">
            <div className="eyebrow mb-3">{ar ? 'أين تتصاعد المخاطر' : 'Where risk is building'}</div>
            <div className="scroll-thin min-h-0 flex-1 overflow-y-auto pe-1">
              <PriorityAirports limit={4} />
            </div>
          </div>
        </div>
      </div>
      <Ticker />
    </div>
  )
}
