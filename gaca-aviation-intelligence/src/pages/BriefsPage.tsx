import { CheckCircle2, Download, FileText, Play, Presentation, Printer, Send } from 'lucide-react'
import { useState } from 'react'
import { airportById, orgById } from '../data/aviation/master'
import { storyFacts } from '../domain/facts'
import { formatDateTime, formatTime, toMs } from '../domain/time'
import type { Bilingual, ExecutiveAction, Locale } from '../domain/types'
import { downloadPlan, PLAN_SECTIONS } from '../features/briefs/briefHtml'
import { Card, Segmented } from '../features/shared/ui'
import { assignForReview, go, startInvestigation } from '../app/controllers'
import { fmtInt, useT } from '../app/i18n'
import { activeRun, useApp } from '../app/store'
import type { ActionPlan } from '../services/tools'
import { PageHeader } from './OverviewPage'

const L = (en: string, ar: string): Bilingual => ({ en, ar })

function PlanColumn({ b, locale }: { b: ActionPlan; locale: Locale }) {
  return (
    <article dir={locale === 'ar' ? 'rtl' : 'ltr'} lang={locale} className="border-t-4 border-se-blue pt-4" data-testid={`plan-${locale}`}>
      <h2 className="text-[1.45rem] font-semibold leading-tight">{b.title[locale]}</h2>
      <div className="num mt-1 text-[0.8rem] text-muted">
        {formatDateTime(b.createdUtc, locale)} · {b.id} · {b.dataVersion}
      </div>
      {PLAN_SECTIONS.map(({ key, title, get }) => {
        const v = get(b)
        if (Array.isArray(v) && !v.length) return null
        return (
          <section key={key} className="mt-4">
            <h3 className="eyebrow !text-se-blue">{title[locale]}</h3>
            {Array.isArray(v) ? (
              <ul className="mt-1 list-disc space-y-1 ps-5 text-[0.93rem] leading-relaxed">
                {v.map((x, i) => (
                  <li key={i}>{x[locale]}</li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[0.97rem] leading-relaxed">{v[locale]}</p>
            )}
          </section>
        )
      })}
    </article>
  )
}

/** Agentic action plan: each measure goes to its owner for approval; nothing is executed by the AI. */
function PlanActions({ b }: { b: ActionPlan }) {
  const { t, p, locale } = useT()
  const ar = locale === 'ar'
  const actions = useApp((s) => s.actions)
  const sent = (a: ActionPlan['actions'][number]) => actions.some((x) => x.briefId === b.id && x.action.en === a.action.en)
  return (
    <div>
      <table className="w-full text-[0.86rem]" data-testid="plan-actions">
        <thead className="text-[0.74rem] text-muted">
          <tr className="border-b border-se-line">
            <th className="py-2 text-start font-medium">{ar ? 'الأولوية' : 'Priority'}</th>
            <th className="py-2 text-start font-medium">{t('owner')}</th>
            <th className="py-2 text-start font-medium">{ar ? 'الإجراء' : 'Action'}</th>
            <th className="py-2 text-end font-medium">{ar ? 'خلال' : 'Within'}</th>
            <th className="py-2 text-end font-medium" />
          </tr>
        </thead>
        <tbody>
          {b.actions.map((a, i) => {
            const o = orgById(a.owner)
            const done = sent(a)
            return (
              <tr key={i} className="border-b border-se-line/70 align-top">
                <td className="py-2 font-semibold">{a.priority}</td>
                <td className="py-2">
                  <span className="chip !text-[0.7rem]" style={{ color: o.color, background: `color-mix(in srgb, ${o.color} 12%, transparent)` }}>
                    {p(o.short)}
                  </span>
                </td>
                <td className="max-w-[36rem] py-2">
                  {p(a.action)}
                  <div className="text-[0.74rem] text-muted">{p(a.benefit)}</div>
                </td>
                <td className="num py-2 text-end">{a.byHours} h</td>
                <td className="py-2 text-end">
                  <button
                    type="button"
                    className={`btn !px-2.5 !py-1 !text-[0.75rem] ${done ? 'btn-ghost' : 'btn-primary'}`}
                    disabled={done}
                    onClick={() => assignForReview({ action: a.action, owner: a.owner, dueHours: a.byHours, briefId: b.id, runId: b.runId })}
                    data-testid={`send-action-${i}`}
                  >
                    {done ? <CheckCircle2 size={13} /> : <Send size={13} />} {done ? (ar ? 'أُرسل' : 'Sent') : t('assign')}
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
      <p className="mt-2 text-[0.75rem] text-muted">{t('recommendationNotDetermination')}</p>
    </div>
  )
}

function ActionsTracker() {
  const { t, p, locale } = useT()
  const actions = useApp((s) => s.actions)
  const update = useApp((s) => s.updateAction)
  const clockMs = useApp((s) => s.clockMs)
  const STATUS: Record<ExecutiveAction['status'], { en: string; ar: string; c: string }> = {
    open: { en: 'Awaiting approval', ar: 'بانتظار الاعتماد', c: 'var(--color-se-blue)' },
    in_review: { en: 'Approved, in progress', ar: 'معتمد، قيد التنفيذ', c: '#9A6200' },
    closed: { en: 'Done', ar: 'منجز', c: '#0E8A66' },
  }
  if (!actions.length) return <p className="text-[0.88rem] text-muted">{t('noActions')}</p>
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-[0.86rem]" data-testid="actions-table">
        <thead>
          <tr className="border-b border-se-line text-[0.75rem] text-muted">
            <th className="py-2 text-start font-medium">ID</th>
            <th className="text-start font-medium">{locale === 'ar' ? 'الإجراء' : 'Action'}</th>
            <th className="text-start font-medium">{t('owner')}</th>
            <th className="text-start font-medium">{t('due')}</th>
            <th className="text-start font-medium">{t('status')}</th>
          </tr>
        </thead>
        <tbody>
          {actions.map((a) => {
            const overdue = a.status !== 'closed' && toMs(a.dueUtc) < clockMs
            return (
              <tr key={a.id} className="border-b border-se-line/60 align-top last:border-0">
                <td className="num py-2 font-semibold">{a.id}</td>
                <td className="max-w-[28rem] py-2">
                  {p(a.action)}
                  <div className="num text-[0.7rem] text-muted">{[a.briefId, a.runId].filter(Boolean).join(' · ')}</div>
                </td>
                <td className="py-2">{p(orgById(a.owner).short)}</td>
                <td className="num py-2" style={{ color: overdue ? '#D92D20' : undefined }}>
                  {formatTime(a.dueUtc, locale)}
                </td>
                <td className="py-2">
                  <select value={a.status} onChange={(e) => update(a.id, { status: e.target.value as ExecutiveAction['status'] })} className="rounded-lg border border-se-line bg-white px-2 py-1 font-semibold" style={{ color: STATUS[a.status].c }} aria-label="status">
                    {(Object.keys(STATUS) as ExecutiveAction['status'][]).map((s) => (
                      <option key={s} value={s}>
                        {STATUS[s][locale]}
                      </option>
                    ))}
                  </select>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

/** The same morning, read two ways. */
export function TraditionalVsAi() {
  const { p, locale } = useT()
  const ar = locale === 'ar'
  const f = storyFacts()
  const conv = airportById(f.reportTop.airportId)!
  const top = airportById(f.riskTop.airportId)!
  const rows: { aspect: Bilingual; old: Bilingual; ai: Bilingual }[] = [
    { aspect: L('Question answered', 'السؤال الذي يجيب عنه'), old: L('What happened yesterday and today?', 'ماذا حدث أمس واليوم؟'), ai: L('What will happen, why, and what should we do?', 'ماذا سيحدث، ولماذا، وماذا نفعل؟') },
    { aspect: L('Top airport', 'المطار الأول'), old: L(`${conv.city.en}: ${f.reportTop.delayed} delayed departures`, `${conv.city.ar}: ${f.reportTop.delayed} مغادرة متأخرة`), ai: L(`${top.city.en}: risk ${f.riskTop.score}, breach in ${f.breachInHours} h`, `${top.city.ar}: مخاطر ${f.riskTop.score}، تجاوز خلال ${f.breachInHours} ساعة`) },
    { aspect: L('Data used', 'البيانات المستخدمة'), old: L('Airport operations only', 'عمليات المطارات فقط'), ai: L('Airports, SAR, SAL, Matarat and MoTLS joined in the lakehouse', 'المطارات وسار وسال ومطارات القابضة ووزارة النقل مجتمعة في المستودع') },
    { aspect: L('Options', 'الخيارات'), old: L('None; a meeting is called', 'لا شيء؛ يُدعى إلى اجتماع'), ai: L(`5 scenarios and ${fmtInt(f.optimizedEvaluated)} packages compared`, `5 سيناريوهات و${fmtInt(f.optimizedEvaluated)} حزمة مقارنة`) },
    { aspect: L('Recommended package', 'الحزمة الموصى بها'), old: L('—', '—'), ai: L(`SAR ${f.scenarios.optimized.costSarM}M, meets both 60-minute thresholds`, `${f.scenarios.optimized.costSarM} مليون ريال، تفي بحدي 60 دقيقة`) },
    { aspect: L('Time to decision', 'الوقت حتى القرار'), old: L('Days of cross-entity calls', 'أيام من الاتصالات بين الجهات'), ai: L('Minutes, with owners and deadlines', 'دقائق، مع المسؤولين والمواعيد') },
  ]
  return (
    <table className="w-full text-[0.86rem]" data-testid="traditional-vs-ai">
      <thead className="text-[0.74rem] text-muted">
        <tr className="border-b border-se-line">
          <th className="py-2 text-start font-medium" />
          <th className="py-2 text-start font-medium">{ar ? 'التقرير التقليدي' : 'Traditional report'}</th>
          <th className="py-2 text-start font-medium">{ar ? 'الذكاء التنفيذي' : 'Executive AI'}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.aspect.en} className="border-b border-se-line/70 align-top">
            <td className="py-2 font-medium">{p(r.aspect)}</td>
            <td className="py-2 text-muted">{p(r.old)}</td>
            <td className="py-2 font-medium text-se-navy">{p(r.ai)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

export function BriefsPage() {
  const { t, p, locale } = useT()
  const run = useApp(activeRun)
  const briefs = useApp((s) => s.briefs)
  const [selectedId, setSelectedId] = useState<string>()
  const [mode, setMode] = useState<'both' | 'ar' | 'en'>('both')
  const live = run?.state === 'completed' ? run.outputs.brief : undefined
  const plan = briefs.find((b) => b.id === selectedId) ?? live ?? briefs[0]
  return (
    <div className="space-y-5 p-6" data-testid="page-briefs">
      <PageHeader title={t('navBriefs')} subtitle={plan ? `${plan.id} · ${plan.validated ? (locale === 'ar' ? 'تم التحقق' : 'validated') : locale === 'ar' ? 'مع تنبيهات' : 'with warnings'}` : undefined}>
        <div className="no-print flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-primary" onClick={() => go('/pack')} data-testid="open-pack">
            <Presentation size={16} /> {locale === 'ar' ? 'الحزمة التنفيذية' : 'Executive pack'}
          </button>
          {plan && (
            <>
              <Segmented<'both' | 'ar' | 'en'>
                ariaLabel="language"
                value={mode}
                onChange={setMode}
                options={[
                  { value: 'both', label: locale === 'ar' ? 'ثنائي اللغة' : 'Bilingual' },
                  { value: 'ar', label: 'العربية' },
                  { value: 'en', label: 'English' },
                ]}
              />
              <button type="button" className="btn btn-ghost" onClick={() => window.print()}>
                <Printer size={16} /> {t('print')}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => downloadPlan(plan)} data-testid="download-plan">
                <Download size={16} /> {t('download')}
              </button>
            </>
          )}
        </div>
      </PageHeader>
      <Card title={p(L('Traditional reporting vs Executive AI', 'التقارير التقليدية مقابل الذكاء التنفيذي'))}>
        <TraditionalVsAi />
      </Card>
      {!plan ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center" data-testid="no-plan">
          <FileText size={36} className="text-muted" />
          <p className="max-w-[32rem] text-muted">{t('noBrief')}</p>
          <button type="button" className="btn btn-primary" onClick={() => startInvestigation()} data-testid="briefs-run">
            <Play size={15} /> {t('runInvestigation')}
          </button>
        </div>
      ) : (
        <>
          {briefs.length > 1 && (
            <div className="no-print flex flex-wrap gap-2">
              {briefs.map((b) => (
                <button key={b.id} type="button" className={`chip ${b.id === plan.id ? 'bg-se-blue text-white' : 'bg-white'}`} onClick={() => setSelectedId(b.id)}>
                  {b.id}
                </button>
              ))}
            </div>
          )}
          <div className="card px-6 py-5">
            <div className={`grid gap-10 ${mode === 'both' ? 'xl:grid-cols-2' : ''}`}>
              {(mode === 'both' ? (['en', 'ar'] as const) : [mode]).map((l) => (
                <PlanColumn key={l} b={plan} locale={l} />
              ))}
            </div>
          </div>
          <Card title={p(L('Actions by owner · human approval required', 'الإجراءات حسب الجهة · يتطلب اعتماداً بشرياً'))}>
            <PlanActions b={plan} />
          </Card>
        </>
      )}
      <Card title={t('actionsTracker')}>
        <ActionsTracker />
      </Card>
    </div>
  )
}
