import { ChevronLeft, ChevronRight, Printer, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { BrandLogo } from '../app/TopBar'
import { airportById, DATA_VERSION, orgById, PUBLISHED } from '../data/aviation/master'
import { storyFacts } from '../domain/facts'
import { formatDate } from '../domain/time'
import { SCENARIO_LABEL, type ScenarioId } from '../domain/models/hajjModel'
import type { Bilingual } from '../domain/types'
import { CountUp } from '../features/shared/CountUp'
import { buildActionPlan } from '../services/tools'
import { fmtInt, useT } from '../app/i18n'
import { useApp } from '../app/store'
import { TraditionalVsAi } from './BriefsPage'

function Big({ label, value, tone = 'var(--color-se-navy)', suffix = '' }: { label: string; value: number; tone?: string; suffix?: string }) {
  return (
    <div className="rounded-3xl bg-se-surface px-7 py-6">
      <div className="text-[1.05rem] text-muted">{label}</div>
      <div className="num mt-1 text-[3.6rem] font-semibold leading-none tracking-tight" style={{ color: tone }}>
        <CountUp value={value} format={(n) => `${fmtInt(n)}${suffix}`} />
      </div>
    </div>
  )
}

function Scaled({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null)
  const [k, setK] = useState(1)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const ro = new ResizeObserver(() => setK(el.clientWidth / 1280))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  return (
    <div ref={ref} className="relative w-full" style={{ height: 720 * k }}>
      <div className="absolute left-0 top-0 origin-top-left" style={{ transform: `scale(${k})` }}>
        {children}
      </div>
    </div>
  )
}

function Slide({ n, total, eyebrow, title, children, print }: { n: number; total: number; eyebrow: string; title: string; children: ReactNode; print?: boolean }) {
  return (
    <section className="pack-slide flex h-[720px] w-[1280px] flex-col overflow-hidden rounded-[28px] bg-white px-16 py-10 text-ink shadow-2xl" data-testid={print ? undefined : `pack-slide-${n}`}>
      <div className="flex items-center justify-between">
        <BrandLogo className="h-12 w-auto" wordmarkClassName="h-7 w-auto" />
        <span className="num text-[1rem] text-muted">
          {n} / {total}
        </span>
      </div>
      <div className="mt-5 text-[1rem] font-semibold uppercase tracking-[0.14em] text-se-blue">{eyebrow}</div>
      <h2 className="mt-1 text-[2.5rem] font-semibold leading-tight text-se-navy">{title}</h2>
      <div className="mt-6 min-h-0 flex-1">{children}</div>
    </section>
  )
}

export function ExecutivePack() {
  const { p, locale } = useT()
  const navigate = useNavigate()
  const f = storyFacts()
  const clockMs = useApp((s) => s.clockMs)
  const saved = useApp((s) => s.briefs[0])
  const [plan] = useState(() => saved ?? buildActionPlan().data)
  const [i, setI] = useState(0)
  const ar = locale === 'ar'
  const L = (en: string, arText: string): Bilingual => ({ en, ar: arText })
  const exit = () => navigate({ pathname: '/briefs', search: window.location.hash.split('?')[1] ?? '' })
  const conv = airportById(f.reportTop.airportId)!
  const top = airportById(f.riskTop.airportId)!
  const ids: ScenarioId[] = ['none', 'airport', 'rail', 'coordinated', 'optimized']

  const slides: { eyebrow: Bilingual; title: Bilingual; body: ReactNode }[] = [
    {
      eyebrow: L('Operation Seamless Hajj', 'عملية حج بلا عوائق'),
      title: L(`Today's report points to ${conv.city.en}. The risk is ${top.city.en}.`, `تقرير اليوم يشير إلى ${conv.city.ar}. والخطر في ${top.city.ar}.`),
      body: (
        <div className="grid h-full grid-cols-2 gap-5">
          <Big label={ar ? `مغادرة متأخرة اليوم في ${conv.city.ar}` : `Delayed departures today, ${conv.city.en}`} value={f.reportTop.delayed} tone="var(--color-se-navy)" />
          <Big label={ar ? `ساعات حتى خرق الطاقة في ${top.city.ar}` : `Hours until ${top.city.en} breaches capacity`} value={f.breachInHours} tone="#D92D20" />
          <Big label={ar ? 'ذروة استخدام الطاقة المعلنة' : 'Peak use of declared capacity'} value={Math.round(f.peakUtil * 100)} suffix="%" tone="#E08A00" />
          <Big label={ar ? 'مطارات بمخاطر مرتفعة' : 'Airports at elevated risk'} value={f.elevatedAirports} tone="#E08A00" />
        </div>
      ),
    },
    {
      eyebrow: L('Traditional reporting vs Executive AI', 'التقارير التقليدية مقابل الذكاء التنفيذي'),
      title: L('The same morning, read two ways', 'الصباح نفسه بقراءتين'),
      body: (
        <div className="text-[1.1rem]">
          <TraditionalVsAi />
        </div>
      ),
    },
    {
      eyebrow: L('Decision simulation', 'محاكاة القرار'),
      title: L('Only a coordinated package keeps both waits within 60 minutes', 'وحدها الحزمة المنسقة تبقي الانتظارين ضمن 60 دقيقة'),
      body: (
        <table className="w-full text-[1.15rem]">
          <thead className="text-[0.95rem] text-muted">
            <tr className="border-b border-se-line">
              <th className="py-2 text-start font-medium">{ar ? 'السيناريو' : 'Scenario'}</th>
              <th className="py-2 text-end font-medium">{ar ? 'انتظار المعالجة' : 'Processing wait'}</th>
              <th className="py-2 text-end font-medium">{ar ? 'انتظار النقل' : 'Onward wait'}</th>
              <th className="py-2 text-end font-medium">{ar ? 'التكلفة' : 'Cost'}</th>
            </tr>
          </thead>
          <tbody>
            {ids.map((id) => {
              const r = f.scenarios[id]
              return (
                <tr key={id} className={`border-b border-se-line/70 ${id === 'optimized' ? 'font-semibold text-se-navy' : ''}`}>
                  <td className="py-3">{p(SCENARIO_LABEL[id])}</td>
                  <td className="num py-3 text-end" style={{ color: r.maxWaitMin > 60 ? '#D92D20' : '#0E8A66' }}>{r.maxWaitMin} {ar ? 'د' : 'min'}</td>
                  <td className="num py-3 text-end" style={{ color: r.maxOnwardWaitMin > 60 ? '#D92D20' : '#0E8A66' }}>{r.maxOnwardWaitMin} {ar ? 'د' : 'min'}</td>
                  <td className="num py-3 text-end">SAR {r.costSarM}M</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      ),
    },
    {
      eyebrow: L('Coordinated national action plan', 'خطة العمل الوطنية المنسقة'),
      title: L(`${plan.actions.length} measures across ${new Set(plan.actions.map((a) => a.owner)).size} organisations, each for approval`, `${plan.actions.length} إجراءات عبر ${new Set(plan.actions.map((a) => a.owner)).size} جهات، كل منها للاعتماد`),
      body: (
        <ul className="space-y-2.5 text-[1.05rem]">
          {plan.actions.slice(0, 7).map((a, k) => (
            <li key={k} className="flex items-start gap-3">
              <span className="chip shrink-0 !text-[0.85rem]" style={{ color: orgById(a.owner).color, background: `color-mix(in srgb, ${orgById(a.owner).color} 12%, transparent)` }}>
                {p(orgById(a.owner).short)}
              </span>
              <span>{p(a.action)}</span>
              <span className="num ms-auto shrink-0 text-muted">{a.byHours} h</span>
            </li>
          ))}
        </ul>
      ),
    },
    {
      eyebrow: L('Vision 2030', 'رؤية 2030'),
      title: L(`${f.projected2030M.toFixed(0)}M passengers projected against a ${f.target2030M}M target`, `${f.projected2030M.toFixed(0)} مليون مسافر متوقع مقابل مستهدف ${f.target2030M} مليون`),
      body: (
        <div className="grid h-full grid-cols-3 gap-5">
          <Big label={ar ? 'المسافرون 2025 (منشور)' : 'Passengers 2025 (published), M'} value={PUBLISHED.results2025.passengersM} />
          <Big label={ar ? 'المتوقع 2030 (مليون)' : 'Projected 2030, M'} value={Math.round(f.projected2030M)} tone="var(--color-se-blue)" />
          <Big label={ar ? 'المستهدف 2030 (منشور)' : 'Target 2030 (published), M'} value={f.target2030M} tone="#D92D20" />
          <Big label={ar ? 'الطاقة المخططة 2030 (مليون)' : 'Planned capacity 2030, M'} value={Math.round(f.capacity2030M)} tone="#C9A227" />
          <Big label={ar ? 'الشحن المتوقع 2030 (ألف طن)' : 'Cargo 2030 projected, kt'} value={Math.round(f.cargo2030Mt * 1000)} tone="#C46A00" />
          <Big label={ar ? 'مستهدف الشحن (ألف طن)' : 'Cargo target, kt'} value={f.cargoTargetMt * 1000} tone="#D92D20" />
        </div>
      ),
    },
  ]
  const total = slides.length
  const go = (n: number) => setI(Math.max(0, Math.min(total - 1, n)))
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const fwd = ar ? 'ArrowLeft' : 'ArrowRight'
      const back = ar ? 'ArrowRight' : 'ArrowLeft'
      if (e.key === fwd || e.key === ' ' || e.key === 'PageDown') go(i + 1)
      else if (e.key === back || e.key === 'PageUp') go(i - 1)
      else if (e.key === 'Escape') exit()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })
  const Prev = ar ? ChevronRight : ChevronLeft
  const Next = ar ? ChevronLeft : ChevronRight
  return (
    <div className="pack flex h-full flex-col items-center justify-center gap-5 px-8 py-6" data-testid="executive-pack">
      <div className="pack-screen w-full max-w-[min(92rem,calc((100vh-9rem)*16/9))]">
        <Scaled>
          <div key={i} className="fade-up">
            <Slide n={i + 1} total={total} eyebrow={p(slides[i].eyebrow)} title={p(slides[i].title)}>
              {slides[i].body}
            </Slide>
          </div>
        </Scaled>
      </div>
      <div className="pack-print hidden">
        {slides.map((s, k) => (
          <Slide key={k} print n={k + 1} total={total} eyebrow={p(s.eyebrow)} title={p(s.title)}>
            {s.body}
          </Slide>
        ))}
      </div>
      <div className="no-print flex items-center gap-3 text-white">
        <button type="button" className="wall-btn" onClick={() => go(i - 1)} disabled={i === 0} aria-label={ar ? 'السابق' : 'Previous'} data-testid="pack-prev">
          <Prev size={20} />
        </button>
        <div className="flex gap-2">
          {slides.map((_, k) => (
            <button key={k} type="button" onClick={() => go(k)} aria-label={`${k + 1}`} className={`h-2.5 rounded-full transition-all ${k === i ? 'w-8 bg-white' : 'w-2.5 bg-white/40'}`} />
          ))}
        </div>
        <button type="button" className="wall-btn" onClick={() => go(i + 1)} disabled={i === total - 1} aria-label={ar ? 'التالي' : 'Next'} data-testid="pack-next">
          <Next size={20} />
        </button>
        <span className="mx-3 text-[0.85rem] text-white/60">
          {formatDate(clockMs, locale)} · {DATA_VERSION}
        </span>
        <button type="button" className="wall-btn" onClick={() => window.print()} aria-label={ar ? 'طباعة' : 'Print'} title={ar ? 'طباعة أو حفظ PDF' : 'Print or save as PDF'}>
          <Printer size={18} />
        </button>
        <button type="button" className="wall-btn" onClick={exit} aria-label={ar ? 'خروج' : 'Exit'} data-testid="pack-exit">
          <X size={18} />
        </button>
      </div>
    </div>
  )
}
