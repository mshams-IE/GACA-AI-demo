import { ArrowUp, ChevronDown, FileText, Loader2, Mic, ShieldCheck, Sparkles, Square, Volume2, Wrench } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { SNAPSHOT } from '../../data/snapshot'
import { formatTime } from '../../domain/time'
import type { AgentStepId, Bilingual } from '../../domain/types'
import type { Intent } from '../../services/expert'
import { stepLabel } from '../../services/orchestrator'
import { askExpert, performExpertAction } from '../../app/controllers'
import { fmtInt, useT } from '../../app/i18n'
import { useApp, type ChatTurn } from '../../app/store'
import { expertById } from '../experts/catalog'
import { RobotAvatar } from '../agents/RobotAvatar'
import { GridMap } from '../map/GridMap'
import { TelemetryCharts } from '../substation/TelemetryCharts'
import { KeyValueList, StepStateChip } from '../shared/ui'
import { canListen, canSpeak, listen, speak, stopSpeaking } from '../voice/voice'

const L = (en: string, ar: string): Bilingual => ({ en, ar })

export function ExpertAvatar({ expertId, size = 32, online }: { expertId?: string; size?: number; online?: boolean }) {
  const e = expertById(expertId)
  return (
    <span className="relative inline-block shrink-0" style={{ width: size, height: size }}>
      <img src={e.portrait} alt="" className="h-full w-full rounded-full object-cover ring-2 ring-white" />
      {online && <span className="absolute bottom-0 end-0 h-[28%] w-[28%] rounded-full bg-se-green ring-2 ring-white" data-testid="expert-online" />}
    </span>
  )
}

function ScopeLine({ turn }: { turn: ChatTurn }) {
  const { t, p, locale } = useT()
  const ss = SNAPSHOT.substations.find((s) => s.id === turn.scope.substationId)
  const region = SNAPSHOT.regions.find((r) => r.id === turn.scope.regionId)
  return (
    <div className="num mt-2 flex flex-wrap gap-x-2 text-[0.68rem] text-muted" data-testid="turn-scope">
      <span>{t('scope')}:</span>
      <span>{ss ? p(ss.name) : region ? p(region.name) : t('national')}</span>
      <span>· {formatTime(turn.scope.clockMs, locale)}</span>
      <span>· SAR {turn.scope.budgetSarM}M</span>
      {turn.runId && <span>· {turn.runId}</span>}
    </div>
  )
}

function RunTurn({ turn }: { turn: ChatTurn }) {
  const { t, p, locale } = useT()
  const run = useApp((s) => (turn.runId ? s.runs[turn.runId] : undefined))
  const showTeam = useApp((s) => s.showTeam)
  if (!run) return null
  const done = run.steps.filter((s) => s.state === 'completed').length
  return (
    <div className="fade-up rounded-2xl border border-se-line bg-se-pale/50 p-3 text-[0.85rem]" data-testid="run-turn">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 font-semibold">
          <Sparkles size={15} className="text-se-blue" />
          {locale === 'ar' ? 'فريق العمليات يحقق' : 'Operations team investigating'}
        </div>
        <StepStateChip state={run.state} />
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white">
        <div className="h-full rounded-full bg-se-blue transition-all duration-500" style={{ width: `${(done / run.steps.length) * 100}%` }} />
      </div>
      {run.recommendation && <p className="mt-2 font-medium">{p(run.recommendation.headline)}</p>}
      {run.state === 'failed' && <p className="mt-2 text-sev-red">{t('recommendationWithheld')}</p>}
      <button type="button" className="mt-1 text-[0.75rem] font-semibold text-se-blue hover:underline" onClick={() => showTeam(run.id)}>
        {t('expand')} →
      </button>
      <ScopeLine turn={turn} />
    </div>
  )
}

const TOOL_LABEL: Record<string, Bilingual> = {
  get_national_situation: L('National situation', 'الوضع الوطني'),
  get_incident_context: L('Incident context', 'سياق الحادثة'),
  trace_affected_network: L('Network trace', 'تتبع الشبكة'),
  assess_substation_condition: L('Asset condition', 'حالة الأصول'),
  calculate_customer_impact: L('Customer impact', 'أثر العملاء'),
  evaluate_restoration_options: L('Restoration options', 'خيارات الاستعادة'),
  validate_recommendation: L('Validation', 'التحقق'),
  get_substation: L('Substation profile', 'ملف المحطة'),
  lookup_prepared_analysis: L('Prepared analysis', 'تحليل معد'),
}

function ToolChips({ names, live }: { names: string[]; live?: boolean }) {
  const { p } = useT()
  if (!names.length) return null
  return (
    <div className="mb-2 flex flex-wrap gap-1.5" data-testid="tool-chips">
      {names.map((n, i) => (
        <span key={i} className={`inline-flex items-center gap-1 rounded-full bg-se-pale px-2 py-0.5 text-[0.7rem] font-medium text-se-blue ${live && i === names.length - 1 ? 'animate-pulse' : ''}`}>
          <Wrench size={11} />
          {TOOL_LABEL[n] ? p(TOOL_LABEL[n]) : n}
        </span>
      ))}
    </div>
  )
}

function SpeakButton({ text }: { text: string }) {
  const { locale } = useT()
  const [on, setOn] = useState(false)
  if (!canSpeak()) return null
  const toggle = () => {
    if (on) return stopSpeaking()
    setOn(true)
    void speak(text, locale).then(() => setOn(false))
  }
  return (
    <button type="button" onClick={toggle} className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[0.72rem] font-semibold ${on ? 'bg-se-blue text-white' : 'text-se-blue hover:bg-se-pale'}`} data-testid="speak-answer" aria-pressed={on}>
      {on ? <Square size={11} /> : <Volume2 size={13} />}
      {on ? (locale === 'ar' ? 'إيقاف' : 'Stop') : locale === 'ar' ? 'استمع' : 'Listen'}
    </button>
  )
}

const andList = (names: string[], ar: boolean) => {
  if (names.length <= 1) return names.join('')
  return ar ? names.join(' و') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`
}

/** The specialists working on one answer: live while they run, then a one-line summary. */
export function TeamStrip({ turn, large }: { turn: ChatTurn; large?: boolean }) {
  const { p, locale } = useT()
  const team = turn.team!
  const run = useApp((s) => (team.runId ? s.runs[team.runId] : undefined))
  const live = useApp((s) => s.liveSteps)
  const showTeam = useApp((s) => s.showTeam)
  const [open, setOpen] = useState(false)
  const ar = locale === 'ar'
  const stateOf = (id: AgentStepId) => (run ? (run.steps.find((x) => x.id === id)?.state ?? 'queued') : live.includes(id) ? 'running' : turn.answer ? 'completed' : 'queued')
  const working = run ? run.state === 'running' : !turn.answer
  const specialists = team.steps.filter((s) => s !== 'orchestrator')
  const whole = specialists.length >= 5
  const names = whole
    ? ar
      ? `الفريق كاملاً (${specialists.length} مختصين)`
      : `the full team (${specialists.length} specialists)`
    : andList((specialists.length ? specialists : team.steps).map((s) => p(stepLabel(s))), ar)
  const elapsed = run?.finishedAtMs ? ((run.finishedAtMs - run.startedAtMs) / 1000).toFixed(1) : undefined
  const activity = run?.steps.find((s) => s.state === 'running' && s.activity)?.activity
  const failed = run?.state === 'failed'
  const line = working
    ? ar
      ? `أستدعي ${names}…`
      : `Calling ${names}…`
    : failed
      ? ar
        ? 'لم يكمل الفريق كل الأدلة'
        : 'The team could not complete every check'
      : ar
        ? `عمل على هذا: ${names}`
        : `${whole ? 'The full team' : names} worked on this`
  const expanded = working || open
  return (
    <div className={`mb-3 rounded-2xl border border-se-line bg-se-surface/70 ${large ? 'px-4 py-3' : 'px-3 py-2'}`} data-testid="team-strip" data-state={working ? 'working' : failed ? 'failed' : 'done'} data-steps={team.steps.join(',')}>
      <div className="flex items-center gap-2">
        {!expanded && (
          <span className="flex -space-x-1.5 rtl:space-x-reverse">
            {team.steps.map((id) => (
              <RobotAvatar key={id} id={id} state={stateOf(id)} size={large ? 26 : 22} />
            ))}
          </span>
        )}
        <span className={`min-w-0 flex-1 truncate font-semibold text-se-navy ${large ? 'text-[0.9rem]' : 'text-[0.78rem]'}`} data-testid="plan-line">
          {working && <Loader2 size={14} className="me-1.5 inline animate-spin text-se-blue" aria-hidden />}
          {line}
          {elapsed && <span className="num ms-1.5 font-normal text-muted">· {elapsed} s</span>}
        </span>
        {!working && (
          <button type="button" onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-0.5 text-[0.75rem] font-semibold text-se-blue hover:underline" aria-expanded={open} data-testid="toggle-team">
            <ChevronDown size={14} className={open ? 'rotate-180' : ''} aria-hidden />
            {open ? (ar ? 'إخفاء' : 'Hide') : ar ? 'التفاصيل' : 'Details'}
          </button>
        )}
        {team.runId && (
          <button type="button" onClick={() => showTeam(team.runId)} className="text-[0.75rem] font-semibold text-se-blue hover:underline" data-testid="show-team">
            {ar ? 'عرض الفريق' : 'Show team'}
          </button>
        )}
      </div>
      {expanded && (
        <ul className={`mt-2.5 flex flex-wrap gap-x-4 gap-y-2`}>
          {team.steps.map((id) => {
            const st = stateOf(id)
            return (
              <li key={id} className="flex items-center gap-2" data-testid={`team-member-${id}`} data-state={st}>
                <RobotAvatar id={id} state={st} size={large ? 38 : 30} />
                <span className={`leading-tight ${large ? 'text-[0.8rem]' : 'text-[0.72rem]'}`}>
                  <span className="block font-semibold text-se-navy">{p(stepLabel(id))}</span>
                  <span className="text-muted">{st === 'running' ? (ar ? 'يعمل' : 'Working') : st === 'completed' ? (ar ? 'تم' : 'Done') : st === 'failed' ? (ar ? 'تعذر' : 'Failed') : ar ? 'بالانتظار' : 'Queued'}</span>
                </span>
              </li>
            )
          })}
        </ul>
      )}
      {working && activity && (
        <p className="mt-2 truncate text-[0.75rem] text-muted" data-testid="team-activity">
          {p(activity)}
        </p>
      )}
    </div>
  )
}

const MAP_INTENTS: Intent[] = ['region_impact', 'customers', 'critical_facility', 'concern_now']
const ASSET_INTENTS: Intent[] = ['substation_status', 'cause', 'attention', 'second_trip']
const PLAN_INTENTS: Intent[] = ['compare_options', 'budget_change', 'demand_scenario', 'recommend', 'restoration_eta', 'other_option']

function InlineCards({ turn, latest }: { turn: ChatTurn; latest: boolean }) {
  const { p, locale } = useT()
  const ar = locale === 'ar'
  const intent = turn.answer!.intent
  const ssId = turn.scope.substationId
  const run = useApp((s) => (turn.team?.runId ? s.runs[turn.team.runId] : undefined) ?? (s.activeRunId ? s.runs[s.activeRunId] : undefined))
  const openReport = useApp((s) => s.openReport)
  const cards: ReactNode[] = []
  if (latest && MAP_INTENTS.includes(intent))
    cards.push(
      <div key="map" className="h-[17rem] overflow-hidden rounded-2xl border border-se-line" data-testid="inline-map">
        <GridMap compact />
      </div>,
    )
  if (ssId && ASSET_INTENTS.includes(intent))
    cards.push(
      <div key="tel" className="rounded-2xl border border-se-line bg-white p-3" data-testid="inline-telemetry">
        <TelemetryCharts substationId={ssId} />
      </div>,
    )
  const plan = run?.outputs.planning
  if (plan && PLAN_INTENTS.includes(intent))
    cards.push(
      <div key="plan" className="rounded-2xl border border-se-line bg-white p-4" data-testid="inline-plan">
        <div className="eyebrow">{ar ? 'ملخص الخطة' : 'Plan summary'}</div>
        <KeyValueList
          compact
          items={[
            { label: L('Options in plan', 'الخيارات في الخطة'), value: plan.plan.optionIds.join(' + ') || '—' },
            { label: L('Cost', 'التكلفة'), value: `SAR ${plan.plan.costSarM.toFixed(1)}M / ${plan.inputs.budgetSarM}M` },
            { label: L('Restored within window', 'المستعادون ضمن النافذة'), value: fmtInt(plan.plan.restoredInWindow) },
            { label: L('Still interrupted', 'ما زالوا منقطعين'), value: fmtInt(plan.plan.remainingInterrupted) },
          ]}
        />
      </div>,
    )
  const brief = run?.outputs.brief
  if (brief && (intent === 'brief' || intent === 'recommend'))
    cards.push(
      <div key="brief" className="flex items-start gap-3 rounded-2xl border border-se-line bg-white p-4" data-testid="inline-brief">
        <FileText size={20} className="mt-0.5 shrink-0 text-se-blue" aria-hidden />
        <div className="min-w-0 flex-1">
          <div className="font-semibold text-se-navy">{p(brief.title)}</div>
          <p className="mt-1 line-clamp-2 text-[0.85rem] text-muted">{p(brief.recommendation)}</p>
        </div>
        <button type="button" className="btn btn-ghost !px-3 !py-1 !text-[0.78rem]" onClick={() => performExpertAction({ kind: 'open_brief', label: L('', '') })} data-testid="inline-open-brief">
          {ar ? 'فتح الملخص' : 'Open brief'}
        </button>
      </div>,
    )
  if (ssId && (ASSET_INTENTS.includes(intent) || intent === 'concern_now'))
    cards.push(
      <button key="report" type="button" className="btn btn-ghost self-start !text-[0.85rem]" onClick={() => openReport(ssId)} data-testid="inline-open-report">
        {ar ? 'فتح تقرير المحطة' : 'Open substation report'}
      </button>,
    )
  if (!cards.length) return null
  return <div className="mt-4 flex flex-col gap-3">{cards}</div>
}

function ExpertTurn({ turn, large, latest }: { turn: ChatTurn; large?: boolean; latest: boolean }) {
  const { p, locale } = useT()
  const a = turn.answer
  const s = turn.stream
  const text = large ? 'text-[1.02rem]' : 'text-[0.9rem]'
  return (
    <div className="fade-up flex gap-3" data-testid={a ? 'expert-answer' : s ? 'expert-stream' : 'expert-pending'} data-intent={a?.intent} data-expert={turn.expertId}>
      <ExpertAvatar expertId={turn.expertId} size={large ? 40 : 32} />
      <div className={`min-w-0 flex-1 ${large ? '' : 'rounded-2xl rounded-ss-sm border border-se-line bg-white p-3.5 shadow-sm'} ${text} leading-relaxed`}>
        {large && <div className="mb-1 text-[0.82rem] font-semibold text-muted">{p(expertById(turn.expertId).persona)}</div>}
        {turn.team && turn.team.steps.length > 0 && <TeamStrip turn={turn} large={large} />}
        {!a && s && (
          <>
            <ToolChips names={s.tools} live />
            {s.text ? (
              <p className="stream-caret whitespace-pre-wrap font-medium text-se-navy">{s.text}</p>
            ) : (
              <p className="flex items-center gap-2 text-[0.82rem] text-muted">
                <Loader2 size={14} className="animate-spin" />
                {s.tools.length ? (locale === 'ar' ? 'يستعلم من البيانات المحكومة…' : 'Querying governed data…') : locale === 'ar' ? 'يحلل الخبير السياق…' : 'The expert is analysing the context…'}
              </p>
            )}
          </>
        )}
        {a && (
          <>
            {a.toolCalls && a.toolCalls.length > 0 && <ToolChips names={a.toolCalls.map((c) => c.name)} />}
            <p className="whitespace-pre-wrap font-medium text-se-navy">{p(a.conclusion)}</p>
            {a.points.length > 0 && (
              <ul className={`mt-2 space-y-1 text-[#33476E] ${large ? 'text-[0.95rem]' : 'text-[0.82rem]'}`}>
                {a.points.map((pt, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="mt-2.5 h-1 w-1 shrink-0 rounded-full bg-se-blue" />
                    <span>{p(pt)}</span>
                  </li>
                ))}
              </ul>
            )}
            {a.metrics.length > 0 && (
              <div className="mt-3 rounded-xl bg-se-surface px-3 py-2">
                <KeyValueList items={a.metrics} compact />
              </div>
            )}
            {large && <InlineCards turn={turn} latest={latest} />}
            {a.actions.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2">
                {a.actions.map((ac, i) => (
                  <button key={i} type="button" className={`btn btn-ghost !px-3 !py-1 ${large ? '!text-[0.85rem]' : '!text-[0.78rem]'}`} onClick={() => performExpertAction(ac)} data-testid={`expert-action-${ac.kind}`}>
                    {p(ac.label)}
                  </button>
                ))}
              </div>
            )}
            {a.source === 'model' && a.grounding?.verified && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#E8F6EE] px-2.5 py-1 text-[0.72rem] font-semibold text-[#0F7B45]" data-testid="grounding-chip">
                <ShieldCheck size={13} />
                {locale === 'ar'
                  ? a.grounding.checked === 1
                    ? 'كل الأرقام مطابقة لنتيجة الأداة'
                    : `كل الأرقام مطابقة لـ ${a.grounding.checked} نتائج أدوات`
                  : `Every figure matched to ${a.grounding.checked === 1 ? 'the tool result' : `${a.grounding.checked} tool results`}`}
              </div>
            )}
            <div className="flex items-end justify-between gap-2">
              <ScopeLine turn={turn} />
              <SpeakButton text={[p(a.conclusion), ...a.points.map((x) => p(x))].join('. ')} />
            </div>
          </>
        )}
      </div>
    </div>
  )
}

export function ChatThread({ large, welcome, className = '' }: { large?: boolean; welcome?: ReactNode; className?: string }) {
  const { locale } = useT()
  const chat = useApp((s) => s.chat)
  const busy = useApp((s) => s.expertBusy)
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [chat, busy])
  const lastExpert = [...chat].reverse().find((t) => t.role === 'expert')?.id
  const waiting = busy && !chat.some((c) => c.role === 'expert' && !c.answer)
  return (
    <div ref={scroller} className={`scroll-thin min-h-0 flex-1 overflow-y-auto ${className}`} aria-live="polite" data-testid="chat-thread">
      <div className={large ? 'mx-auto w-full max-w-[56rem] space-y-6 px-6 py-8' : 'space-y-3 px-4 py-2'}>
        {chat.length === 0 && welcome}
        {chat.map((turn) =>
          turn.role === 'user' ? (
            <div key={turn.id} className="fade-up flex justify-end">
              <div className={`max-w-[85%] rounded-2xl rounded-se-sm bg-se-blue text-white ${large ? 'px-4 py-2.5 text-[1.02rem]' : 'px-3.5 py-2 text-[0.9rem]'}`} data-testid="user-turn">
                {turn.text}
              </div>
            </div>
          ) : turn.role === 'run' ? (
            <RunTurn key={turn.id} turn={turn} />
          ) : (
            <ExpertTurn key={turn.id} turn={turn} large={large} latest={turn.id === lastExpert} />
          ),
        )}
        {waiting && (
          <div className="flex items-center gap-2 text-[0.82rem] text-muted">
            <Loader2 size={15} className="animate-spin" /> {locale === 'ar' ? 'يحلل الخبير السياق…' : 'The expert is analysing the context…'}
          </div>
        )}
      </div>
    </div>
  )
}

export function Composer({ large, prompts = [], placeholder }: { large?: boolean; prompts?: Bilingual[]; placeholder?: string }) {
  const { t, p, locale } = useT()
  const busy = useApp((s) => s.expertBusy)
  const [input, setInput] = useState('')
  const [listening, setListening] = useState(false)
  const stopListening = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => stopListening.current?.(), [])
  const submit = (q: string) => {
    if (!q.trim() || busy) return
    setInput('')
    void askExpert(q)
  }
  const toggleMic = () => {
    if (listening) return stopListening.current?.()
    stopSpeaking()
    setListening(true)
    stopListening.current = listen(
      locale,
      (text, final) => {
        setInput(text)
        if (final) submit(text)
      },
      () => setListening(false),
    )
  }
  const btn = large ? 'h-11 w-11' : 'h-8 w-8'
  return (
    <div className={large ? 'mx-auto w-full max-w-[56rem] px-6 pb-6 pt-2' : 'border-t border-se-line px-4 pb-4 pt-2'}>
      {prompts.length > 0 && (
        <div className={`scroll-thin -mx-1 mb-2 flex flex-wrap gap-1.5 overflow-y-auto px-1 ${large ? 'max-h-[5rem]' : 'max-h-[6.2rem]'}`} aria-label={t('suggested')}>
          {prompts.map((q, i) => (
            <button
              key={i}
              type="button"
              onClick={() => submit(p(q))}
              disabled={busy}
              className={`rounded-full border border-se-line bg-white text-[#33476E] hover:border-se-blue hover:text-se-blue disabled:opacity-50 ${large ? 'px-3 py-1.5 text-[0.85rem]' : 'px-2.5 py-1 text-[0.74rem]'}`}
              data-testid="prompt-chip"
            >
              {p(q)}
            </button>
          ))}
        </div>
      )}
      <form
        onSubmit={(e) => {
          e.preventDefault()
          submit(input)
        }}
        className={`flex items-center gap-2 border border-se-line focus-within:border-se-blue ${large ? 'rounded-[1.6rem] bg-white px-3 py-2.5 shadow-[0_10px_30px_-18px_rgb(0_31_94/0.35)]' : 'rounded-2xl bg-se-surface px-3 py-1.5'}`}
      >
        {canListen() && (
          <button
            type="button"
            onClick={toggleMic}
            disabled={busy}
            className={`relative flex ${btn} shrink-0 items-center justify-center rounded-full ${listening ? 'mic-live bg-sev-red text-white' : 'text-se-blue hover:bg-se-pale'} disabled:opacity-40`}
            aria-label={locale === 'ar' ? 'تحدث' : 'Speak'}
            aria-pressed={listening}
            data-testid="expert-mic"
          >
            <Mic size={large ? 20 : 16} />
          </button>
        )}
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={listening ? (locale === 'ar' ? 'أستمع…' : 'Listening…') : (placeholder ?? t('ask'))}
          className={`min-w-0 flex-1 bg-transparent !outline-none ${large ? 'py-2 text-[1.08rem]' : 'py-1.5 text-[0.92rem]'}`}
          aria-label={t('ask')}
          data-testid="expert-input"
        />
        <button type="submit" disabled={!input.trim() || busy} className={`flex ${btn} items-center justify-center rounded-full bg-se-blue text-white disabled:opacity-40`} aria-label={t('send')}>
          <ArrowUp size={large ? 20 : 16} />
        </button>
      </form>
    </div>
  )
}
