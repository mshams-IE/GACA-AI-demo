import { CheckCircle2, Send, Sparkles, XCircle } from 'lucide-react'
import { useMemo } from 'react'
import { Area, CartesianGrid, ComposedChart, Legend, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { orgById } from '../data/aviation/master'
import { ASSUMPTIONS, HAJJ_DATES, LEVERS, meetsStandards, NO_LEVERS, ONWARD_STANDARD_MIN, optimize, SCENARIO_LABEL, scenarioLevers, simulate, WAIT_STANDARD_MIN, type HajjLevers, type LeverKey, type ScenarioId } from '../domain/models/hajjModel'
import type { Bilingual } from '../domain/types'
import { validatePlan } from '../services/tools'
import { assignForReview } from '../app/controllers'
import { fmtInt, useT } from '../app/i18n'
import { useApp } from '../app/store'
import { Card, SourceTag } from '../features/shared/ui'
import { PageHeader } from './OverviewPage'

const L = (en: string, ar: string): Bilingual => ({ en, ar })
const SCENARIOS: ScenarioId[] = ['none', 'airport', 'rail', 'coordinated', 'optimized']

function sameLevers(a: HajjLevers, b: HajjLevers) {
  return (Object.keys(a) as (keyof HajjLevers)[]).every((k) => a[k] === b[k])
}

/** Decision simulator: the same hourly model the agents use, with every lever in the executive's hands. */
export function SimulatorPage() {
  const { t, p, locale } = useT()
  const ar = locale === 'ar'
  const levers = useApp((s) => s.levers)
  const scenarioId = useApp((s) => s.scenarioId)
  const setScenario = useApp((s) => s.setScenario)
  const setLevers = useApp((s) => s.setLevers)
  const base = useMemo(() => simulate(NO_LEVERS), [])
  const r = useMemo(() => simulate(levers), [levers])
  const v = useMemo(() => validatePlan(levers).data, [levers])
  const ok = meetsStandards(r)
  const custom = !sameLevers(levers, scenarioLevers(scenarioId))
  const series = useMemo(
    () =>
      r.hours
        .filter((h) => h.h >= 10)
        .map((h, i) => ({
          t: `${HAJJ_DATES[h.day].slice(5)} ${String(h.h % 24).padStart(2, '0')}h`,
          wait: Math.round(h.waitMin),
          onward: Math.round(Math.min(h.onwardWaitMin, 600)),
          base: Math.round(base.hours.find((b) => b.h === h.h)?.waitMin ?? 0),
          i,
        })),
    [r, base],
  )
  const kpis = [
    { id: 'wait', label: L('Max processing wait', 'أقصى انتظار للمعالجة'), value: `${r.maxWaitMin} ${ar ? 'د' : 'min'}`, ok: r.maxWaitMin <= WAIT_STANDARD_MIN, was: base.maxWaitMin },
    { id: 'onward', label: L('Max onward-transport wait', 'أقصى انتظار للنقل اللاحق'), value: `${r.maxOnwardWaitMin} ${ar ? 'د' : 'min'}`, ok: r.maxOnwardWaitMin <= ONWARD_STANDARD_MIN, was: base.maxOnwardWaitMin },
    { id: 'affected', label: L('Passengers waiting over 60 min', 'مسافرون بانتظار يتجاوز 60 دقيقة'), value: fmtInt(r.paxAffected), ok: r.paxAffected === 0, was: base.paxAffected },
    { id: 'cost', label: L('Estimated cost', 'التكلفة التقديرية'), value: `SAR ${r.costSarM}M`, ok: true, was: undefined },
  ]
  const opt = optimize()
  return (
    <div className="space-y-5 p-6" data-testid="page-simulator">
      <PageHeader
        title={t('navSimulator')}
        subtitle={p(L('Operation Seamless Hajj · King Abdulaziz International Airport, Jeddah · next 9 days, hour by hour', 'عملية حج بلا عوائق · مطار الملك عبدالعزيز الدولي بجدة · الأيام التسعة القادمة ساعة بساعة'))}
      >
        <SourceTag kind="synthetic" />
      </PageHeader>
      <div className="flex flex-wrap gap-2" role="group" aria-label={t('scenario')} data-testid="scenario-buttons">
        {SCENARIOS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={scenarioId === id && !custom}
            onClick={() => setScenario(id, scenarioLevers(id))}
            className={`btn ${scenarioId === id && !custom ? 'btn-primary' : 'btn-ghost bg-white'}`}
            data-testid={`scenario-${id}`}
          >
            {id === 'optimized' && <Sparkles size={15} />}
            {p(SCENARIO_LABEL[id])}
          </button>
        ))}
        {custom && <span className="chip self-center bg-se-pale text-se-blue">{ar ? 'حزمة مخصصة' : 'Custom package'}</span>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4" data-testid="sim-kpis">
        {kpis.map((k) => (
          <div key={k.id} className="card px-5 py-4" data-testid={`sim-kpi-${k.id}`}>
            <div className="num text-[2rem] font-semibold leading-none" style={{ color: k.ok ? '#0E8A66' : '#D92D20' }}>
              {k.value}
            </div>
            <div className="mt-1.5 text-[0.92rem] font-medium">{p(k.label)}</div>
            {k.was !== undefined && <div className="text-[0.76rem] text-muted">{ar ? `دون تدخل: ${fmtInt(k.was)}` : `No intervention: ${fmtInt(k.was)}`}</div>}
          </div>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_26rem]">
        <Card title={p(L('Waiting time, hour by hour', 'وقت الانتظار ساعة بساعة'))}>
          <div className="h-[22rem]" dir="ltr" data-testid="sim-chart">
            <ResponsiveContainer>
              <ComposedChart data={series} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                <CartesianGrid stroke="#EEF1F6" vertical={false} />
                <XAxis dataKey="t" tick={{ fontSize: 10 }} interval={23} />
                <YAxis tick={{ fontSize: 11 }} width={40} unit="m" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <ReferenceLine y={WAIT_STANDARD_MIN} stroke="#D92D20" strokeDasharray="5 4" label={{ value: '60 min', fontSize: 10, fill: '#D92D20', position: 'insideTopLeft' }} />
                <Area dataKey="base" name={ar ? 'دون تدخل (المعالجة)' : 'No intervention (processing)'} stroke="#C9D3E3" fill="#EEF1F6" />
                <Line dataKey="wait" name={ar ? 'انتظار المعالجة' : 'Processing wait'} stroke="var(--color-se-blue)" strokeWidth={2.5} dot={false} />
                <Line dataKey="onward" name={ar ? 'انتظار النقل اللاحق' : 'Onward transport wait'} stroke="#C9A227" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          {r.firstBreachInHours !== undefined ? (
            <p className="mt-2 text-[0.85rem] text-sev-red" data-testid="sim-breach">
              {ar ? `أول تجاوز لحد 60 دقيقة بعد ${r.firstBreachInHours} ساعة من الآن.` : `First breach of the 60-minute threshold ${r.firstBreachInHours} hours from now.`}
            </p>
          ) : (
            <p className="mt-2 text-[0.85rem] text-[#0E8A66]" data-testid="sim-breach">
              {ar ? 'لا تجاوز لحد انتظار المعالجة خلال الأيام التسعة.' : 'No breach of the processing-wait threshold in the 9 days.'}
            </p>
          )}
        </Card>
        <Card title={p(L('Levers and their owners', 'الروافع والجهات المسؤولة'))}>
          <div className="space-y-3" data-testid="levers">
            {(Object.keys(LEVERS) as LeverKey[]).map((k) => {
              const def = LEVERS[k]
              const org = orgById(def.owner)
              const val = Number(levers[k])
              const toggle = def.max === 1
              return (
                <div key={k} className="text-[0.84rem]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-medium">{p(def.label)}</span>
                    <span className="chip !py-0 !text-[0.66rem]" style={{ background: `color-mix(in srgb, ${org.color} 12%, transparent)`, color: org.color }}>
                      {p(org.short)}
                    </span>
                  </div>
                  {toggle ? (
                    <label className="mt-1 flex items-center gap-2">
                      <input type="checkbox" checked={!!levers[k]} onChange={(e) => setLevers({ [k]: e.target.checked } as Partial<HajjLevers>)} data-testid={`lever-${k}`} />
                      <span className="text-muted">{val ? (ar ? 'مفعل' : 'On') : ar ? 'غير مفعل' : 'Off'}</span>
                    </label>
                  ) : (
                    <div className="mt-1 flex items-center gap-2" dir="ltr">
                      <input type="range" min={0} max={def.max} step={def.step} value={val} onChange={(e) => setLevers({ [k]: Number(e.target.value) } as Partial<HajjLevers>)} className="flex-1 accent-se-blue" aria-label={p(def.label)} data-testid={`lever-${k}`} />
                      <span className="num w-16 text-end font-semibold">
                        {k === 'extraBuses' ? fmtInt(val) : `+${val}%`}
                      </span>
                    </div>
                  )}
                  <div className="text-[0.7rem] text-muted">
                    {p(def.constraint)} · {ar ? `مهلة ${def.leadDays} يوم` : `lead ${def.leadDays} d`}
                  </div>
                </div>
              )
            })}
            <div className="border-t border-se-line pt-3 text-[0.84rem]">
              <div className="font-medium">{ar ? 'صدمة طلب (اختبار حساسية)' : 'Demand shock (stress test)'}</div>
              <div className="mt-1 flex items-center gap-2" dir="ltr">
                <input type="range" min={-10} max={15} step={1} value={levers.demandShockPct} onChange={(e) => setLevers({ demandShockPct: Number(e.target.value) })} className="flex-1 accent-se-blue" aria-label="demand shock" data-testid="lever-demandShockPct" />
                <span className="num w-16 text-end font-semibold">{levers.demandShockPct > 0 ? '+' : ''}{levers.demandShockPct}%</span>
              </div>
            </div>
          </div>
        </Card>
      </div>
      <div className="grid gap-5 xl:grid-cols-3">
        <Card title={p(L('Validation', 'التحقق'))}>
          <ul className="space-y-1.5 text-[0.84rem]" data-testid="sim-validation">
            {v.checks.map((c, i) => (
              <li key={i} className="flex items-start gap-2">
                {c.ok ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-[#0E8A66]" /> : <XCircle size={16} className="mt-0.5 shrink-0 text-sev-red" />}
                {p(c.label)}
              </li>
            ))}
          </ul>
          {r.warnings.length > 0 && (
            <ul className="mt-3 space-y-1 text-[0.78rem] text-[#7a4d00]">
              {r.warnings.map((w, i) => (
                <li key={i}>• {p(w)}</li>
              ))}
            </ul>
          )}
        </Card>
        <Card title={p(L('Who must approve', 'من يجب أن يعتمد'))}>
          {v.approvals.length ? (
            <ul className="space-y-2 text-[0.84rem]">
              {v.approvals.map((a, i) => (
                <li key={i} className="flex items-center justify-between gap-2">
                  <span>{p(a.lever)}</span>
                  <span className="chip !text-[0.68rem]" style={{ color: orgById(a.owner).color, background: `color-mix(in srgb, ${orgById(a.owner).color} 12%, transparent)` }}>
                    {p(orgById(a.owner).short)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="text-[0.84rem] text-muted">{ar ? 'لا روافع مفعلة.' : 'No levers set.'}</div>
          )}
          <button
            type="button"
            className="btn btn-primary mt-4 w-full justify-center"
            disabled={!v.approvals.length}
            onClick={() => {
              for (const a of v.approvals) assignForReview({ action: a.lever, owner: a.owner, dueHours: 24 })
            }}
            data-testid="send-approvals"
          >
            <Send size={15} /> {t('assign')}
          </button>
          <p className="mt-2 text-[0.72rem] text-muted">{t('recommendationNotDetermination')}</p>
        </Card>
        <Card title={p(L('How the AI-optimised package is found', 'كيف تُحدد الحزمة المحسّنة'))}>
          <p className="text-[0.84rem] text-[#33476E]">
            {ar
              ? `يقيّم المحسِّن ${fmtInt(opt.evaluated)} مزيجاً ممكناً من الروافع ويختار أقلها تكلفة مع إبقاء انتظار المعالجة والنقل ضمن 60 دقيقة: ${opt.result.costSarM} مليون ريال.`
              : `The optimiser evaluates ${fmtInt(opt.evaluated)} feasible lever combinations and picks the cheapest that keeps processing and onward waits within 60 minutes: SAR ${opt.result.costSarM}M.`}
          </p>
          <div className="mt-2 text-[0.84rem] font-medium" data-testid="sim-standard" style={{ color: ok ? '#0E8A66' : '#D92D20' }}>
            {ok ? (ar ? 'الحزمة الحالية تفي بالحدين.' : 'The current package meets both thresholds.') : ar ? 'الحزمة الحالية لا تفي بالحدين.' : 'The current package does not meet both thresholds.'}
          </div>
          <details className="mt-3 text-[0.75rem] text-muted">
            <summary className="cursor-pointer">{t('assumptions')}</summary>
            <ul className="mt-1 space-y-1">
              {ASSUMPTIONS.map((a, i) => (
                <li key={i}>• {p(a)}</li>
              ))}
            </ul>
          </details>
        </Card>
      </div>
    </div>
  )
}
