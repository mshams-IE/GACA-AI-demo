import { ArrowUp, Bot, Loader2, Mic, ShieldCheck, Sparkles, Square, Volume2, Wrench } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { SNAPSHOT } from '../../data/snapshot'
import { formatTime } from '../../domain/time'
import { FOLLOW_UPS, SUGGESTED_PROMPTS } from '../../services/expert'
import { askExpert, performExpertAction } from '../../app/controllers'
import { useT } from '../../app/i18n'
import { useApp, type ChatTurn } from '../../app/store'
import { KeyValueList, StepStateChip } from '../shared/ui'
import { canListen, canSpeak, listen, speak, stopSpeaking } from '../voice/voice'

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
  const setExpanded = useApp((s) => s.setAgentExpanded)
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
        <div className="h-full rounded-full bg-se-blue transition-all duration-500" style={{ width: `${(done / 7) * 100}%` }} />
      </div>
      {run.recommendation && <p className="mt-2 font-medium">{p(run.recommendation.headline)}</p>}
      {run.state === 'failed' && <p className="mt-2 text-sev-red">{t('recommendationWithheld')}</p>}
      <button type="button" className="mt-1 text-[0.75rem] font-semibold text-se-blue hover:underline" onClick={() => setExpanded(true)}>
        {t('expand')} →
      </button>
      <ScopeLine turn={turn} />
    </div>
  )
}

const TOOL_LABEL: Record<string, { en: string; ar: string }> = {
  get_national_situation: { en: 'National situation', ar: 'الوضع الوطني' },
  get_incident_context: { en: 'Incident context', ar: 'سياق الحادثة' },
  trace_affected_network: { en: 'Network trace', ar: 'تتبع الشبكة' },
  assess_substation_condition: { en: 'Asset condition', ar: 'حالة الأصول' },
  calculate_customer_impact: { en: 'Customer impact', ar: 'أثر العملاء' },
  evaluate_restoration_options: { en: 'Restoration options', ar: 'خيارات الاستعادة' },
  validate_recommendation: { en: 'Validation', ar: 'التحقق' },
  get_substation: { en: 'Substation profile', ar: 'ملف المحطة' },
  lookup_prepared_analysis: { en: 'Prepared analysis', ar: 'تحليل معد' },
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

function StreamTurn({ turn }: { turn: ChatTurn }) {
  const { locale } = useT()
  const s = turn.stream!
  return (
    <div className="fade-up flex gap-2.5" data-testid="expert-stream">
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-se-navy text-white">
        <Bot size={16} />
      </div>
      <div className="min-w-0 flex-1 rounded-2xl rounded-ss-sm border border-se-line bg-white p-3.5 text-[0.9rem] leading-relaxed shadow-sm">
        <ToolChips names={s.tools} live />
        {s.text ? (
          <p className="stream-caret whitespace-pre-wrap font-medium text-se-navy">{s.text}</p>
        ) : (
          <p className="flex items-center gap-2 text-[0.82rem] text-muted">
            <Loader2 size={14} className="animate-spin" />
            {s.tools.length ? (locale === 'ar' ? 'يستعلم من البيانات المحكومة…' : 'Querying governed data…') : locale === 'ar' ? 'يحلل الخبير السياق…' : 'The expert is analysing the context…'}
          </p>
        )}
      </div>
    </div>
  )
}

function AnswerTurn({ turn }: { turn: ChatTurn }) {
  const { p, locale } = useT()
  const a = turn.answer!
  return (
    <div className="fade-up flex gap-2.5" data-testid="expert-answer" data-intent={a.intent}>
      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-se-navy text-white">
        <Bot size={16} />
      </div>
      <div className="min-w-0 flex-1 rounded-2xl rounded-ss-sm border border-se-line bg-white p-3.5 text-[0.9rem] leading-relaxed shadow-sm">
        {a.toolCalls && a.toolCalls.length > 0 && <ToolChips names={a.toolCalls.map((c) => c.name)} />}
        <p className="whitespace-pre-wrap font-medium text-se-navy">{p(a.conclusion)}</p>
        {a.points.length > 0 && (
          <ul className="mt-2 space-y-1 text-[0.82rem] text-[#33476E]">
            {a.points.map((pt, i) => (
              <li key={i} className="flex gap-2">
                <span className="mt-2 h-1 w-1 shrink-0 rounded-full bg-se-blue" />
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
        {a.actions.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {a.actions.map((ac, i) => (
              <button key={i} type="button" className="btn btn-ghost !px-3 !py-1 !text-[0.78rem]" onClick={() => performExpertAction(ac)} data-testid={`expert-action-${ac.kind}`}>
                {p(ac.label)}
              </button>
            ))}
          </div>
        )}
        {a.source === 'model' && a.grounding?.verified && (
          <div className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#E8F6EE] px-2.5 py-1 text-[0.72rem] font-semibold text-[#0F7B45]" data-testid="grounding-chip">
            <ShieldCheck size={13} />
            {locale === 'ar'
              ? a.grounding.checked === 1 ? 'كل الأرقام مطابقة لنتيجة الأداة' : `كل الأرقام مطابقة لـ ${a.grounding.checked} نتائج أدوات`
              : `Every figure matched to ${a.grounding.checked === 1 ? 'the tool result' : `${a.grounding.checked} tool results`}`}
          </div>
        )}
        <div className="flex items-end justify-between gap-2">
          <ScopeLine turn={turn} />
          <SpeakButton text={[p(a.conclusion), ...a.points.map((x) => p(x))].join('. ')} />
        </div>
      </div>
    </div>
  )
}

const SP = SUGGESTED_PROMPTS
const ROUTE_PROMPTS: Record<string, number[]> = {
  '/': [0, 1, 2, 7, 12],
  '/outages': [3, 4, 5, 6, 7, 8],
  '/planning': [7, 9, 10, 11, 8],
  '/briefs': [12, 0, 10],
  '/architecture': [13, 0, 3],
}

function useContextPrompts(followUp: boolean) {
  const { pathname } = useLocation()
  const regionId = useApp((s) => s.regionId)
  const substationId = useApp((s) => s.substationId)
  return useMemo(() => {
    const idx = ROUTE_PROMPTS[pathname] ?? ROUTE_PROMPTS['/']
    let list = idx.map((i) => SP[i])
    if (pathname === '/' && substationId) list = [SP[3], SP[5], SP[7], ...list.filter((x) => x !== SP[3] && x !== SP[5] && x !== SP[7])]
    else if (pathname === '/' && regionId) {
      const r = SNAPSHOT.regions.find((x) => x.id === regionId)!
      list = [{ en: `Which substations need attention in ${r.name.en}?`, ar: `أي المحطات تحتاج انتباهاً في ${r.name.ar}؟` }, ...list.filter((x) => x !== SP[2])]
    }
    const rest = SP.filter((x) => !list.includes(x))
    return followUp ? [...FOLLOW_UPS, ...list, ...rest].slice(0, 8) : [...list, ...rest].slice(0, 9)
  }, [pathname, regionId, substationId, followUp])
}

export function ExpertPanel() {
  const { t, p, locale } = useT()
  const chat = useApp((s) => s.chat)
  const busy = useApp((s) => s.expertBusy)
  const substationId = useApp((s) => s.substationId)
  const regionId = useApp((s) => s.regionId)
  const mode = useApp((s) => s.expertMode)
  const [input, setInput] = useState('')
  const [listening, setListening] = useState(false)
  const stopListening = useRef<(() => void) | undefined>(undefined)
  useEffect(() => () => stopListening.current?.(), [])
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
  const scroller = useRef<HTMLDivElement>(null)
  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }, [chat, busy])
  const ss = SNAPSHOT.substations.find((s) => s.id === substationId)
  const region = SNAPSHOT.regions.find((r) => r.id === regionId)
  const submit = (q: string) => {
    if (!q.trim() || busy) return
    setInput('')
    void askExpert(q)
  }
  const prompts = useContextPrompts(chat.length > 0)
  return (
    <section className="flex min-h-0 flex-1 flex-col" data-testid="expert-panel">
      <header className="flex items-center gap-3 px-4 pb-2 pt-3">
        <div className="relative flex h-10 w-10 items-center justify-center rounded-2xl bg-gradient-to-br from-se-blue to-se-navy text-white">
          <Bot size={20} />
          <span className="absolute -bottom-0.5 -end-0.5 h-3 w-3 rounded-full border-2 border-white bg-se-green" />
        </div>
        <div className="min-w-0">
          <h2 className="truncate text-[1.02rem] font-semibold">{t('expertName')}</h2>
          <div className="truncate text-[0.72rem] text-muted">
            {t('scope')}: {ss ? p(ss.name) : region ? p(region.name) : t('national')}
            {mode.kind === 'model' && mode.model && (
              <span className="ms-1.5" data-testid="expert-model" dir="ltr">
                · {mode.model}
              </span>
            )}
          </div>
        </div>
      </header>
      <div ref={scroller} className="scroll-thin min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-2" aria-live="polite">
        {chat.length === 0 && (
          <div className="rounded-2xl bg-se-surface p-4 text-[0.88rem] leading-relaxed text-[#33476E]">
            {locale === 'ar'
              ? 'أتابع الشبكة الوطنية وأستطيع شرح الحوادث وتقييم المحطات وأثرها على العملاء، ثم تشغيل فريق العمليات لمقارنة خيارات الاستعادة وإعداد ملخصك.'
              : 'I follow the national network and can explain incidents, assess substations and their customer impact, then engage the operations team to compare restoration options and prepare your brief.'}
          </div>
        )}
        {chat.map((turn) =>
          turn.role === 'user' ? (
            <div key={turn.id} className="fade-up flex justify-end">
              <div className="max-w-[85%] rounded-2xl rounded-se-sm bg-se-blue px-3.5 py-2 text-[0.9rem] text-white" data-testid="user-turn">
                {turn.text}
              </div>
            </div>
          ) : turn.role === 'run' ? (
            <RunTurn key={turn.id} turn={turn} />
          ) : turn.stream && !turn.answer ? (
            <StreamTurn key={turn.id} turn={turn} />
          ) : (
            <AnswerTurn key={turn.id} turn={turn} />
          ),
        )}
        {busy && !chat.some((c) => c.stream && !c.answer) && (
          <div className="flex items-center gap-2 text-[0.82rem] text-muted">
            <Loader2 size={15} className="animate-spin" /> {locale === 'ar' ? 'يحلل الخبير السياق…' : 'The expert is analysing the context…'}
          </div>
        )}
      </div>
      <div className="border-t border-se-line px-4 pb-4 pt-2">
        <div className="scroll-thin -mx-1 mb-2 flex max-h-[6.2rem] flex-wrap gap-1.5 overflow-y-auto px-1" aria-label={t('suggested')}>
          {prompts.map((q, i) => (
            <button key={i} type="button" onClick={() => submit(p(q))} disabled={busy} className="rounded-full border border-se-line bg-white px-2.5 py-1 text-[0.74rem] text-[#33476E] hover:border-se-blue hover:text-se-blue disabled:opacity-50" data-testid="prompt-chip">
              {p(q)}
            </button>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            submit(input)
          }}
          className="flex items-center gap-2 rounded-2xl border border-se-line bg-se-surface px-3 py-1.5 focus-within:border-se-blue"
        >
          {canListen() && (
            <button
              type="button"
              onClick={toggleMic}
              disabled={busy}
              className={`relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${listening ? 'mic-live bg-sev-red text-white' : 'text-se-blue hover:bg-se-pale'} disabled:opacity-40`}
              aria-label={locale === 'ar' ? 'تحدث' : 'Speak'}
              aria-pressed={listening}
              data-testid="expert-mic"
            >
              <Mic size={16} />
            </button>
          )}
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder={listening ? (locale === 'ar' ? 'أستمع…' : 'Listening…') : t('ask')} className="min-w-0 flex-1 bg-transparent py-1.5 text-[0.92rem] outline-none" aria-label={t('ask')} data-testid="expert-input" />
          <button type="submit" disabled={!input.trim() || busy} className="flex h-8 w-8 items-center justify-center rounded-full bg-se-blue text-white disabled:opacity-40" aria-label={t('send')}>
            <ArrowUp size={16} />
          </button>
        </form>
      </div>
    </section>
  )
}
