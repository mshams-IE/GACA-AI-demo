import { DATA_VERSION, PUBLISHED } from '../data/aviation/master'
import { formatTime } from '../domain/time'
import type { AgentStepId, Bilingual } from '../domain/types'
import { SCENARIO_LABEL } from '../domain/models/hajjModel'
import { answerLocally, type ExpertAnswer, type ExpertHooks, type ExpertProvider, type ExpertRequest, type Intent } from './expert'
import { LLM_TOOLS, TOOL_STEP, runLlmTool, ungroundedNumbers, unknownIdentifiers } from './llmTools'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant' | 'tool'
  content: string | null
  tool_calls?: { id: string; type: 'function'; function: { name: string; arguments: string } }[]
  tool_call_id?: string
}

export interface HistoryTurn {
  question: string
  answer: string
}

export function expertEndpoint() {
  return new URL('api/expert', document.baseURI).toString()
}

export async function probeExpertEndpoint(timeoutMs = 2500): Promise<{ configured: boolean; model?: string }> {
  if (location.protocol === 'file:') return { configured: false }
  try {
    const ctl = new AbortController()
    const id = setTimeout(() => ctl.abort(), timeoutMs)
    const res = await fetch(expertEndpoint(), { signal: ctl.signal })
    clearTimeout(id)
    if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) return { configured: false }
    const j = (await res.json()) as { configured?: boolean; model?: string }
    return { configured: !!j.configured, model: j.model }
  } catch {
    return { configured: false }
  }
}

interface StreamResult {
  content: string
  toolCalls: NonNullable<ChatMessage['tool_calls']>
}

async function readCompletion(res: Response, onToken?: (t: string) => void): Promise<StreamResult> {
  const type = res.headers.get('content-type') ?? ''
  if (!type.includes('event-stream')) {
    const j = await res.json()
    const m = j.choices?.[0]?.message ?? {}
    if (m.content) onToken?.(m.content)
    return { content: m.content ?? '', toolCalls: m.tool_calls ?? [] }
  }
  const reader = res.body!.getReader()
  const dec = new TextDecoder()
  let buf = ''
  let content = ''
  const calls: { id: string; name: string; args: string }[] = []
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buf += dec.decode(value, { stream: true })
    let i: number
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      if (!line.startsWith('data:')) continue
      const data = line.slice(5).trim()
      if (data === '[DONE]') continue
      let j: { choices?: { delta?: { content?: string; tool_calls?: { index: number; id?: string; function?: { name?: string; arguments?: string } }[] } }[] }
      try {
        j = JSON.parse(data)
      } catch {
        continue
      }
      const d = j.choices?.[0]?.delta
      if (!d) continue
      if (d.content) {
        content += d.content
        onToken?.(d.content)
      }
      for (const tc of d.tool_calls ?? []) {
        const slot = (calls[tc.index] ??= { id: '', name: '', args: '' })
        if (tc.id) slot.id = tc.id
        if (tc.function?.name) slot.name += tc.function.name
        if (tc.function?.arguments) slot.args += tc.function.arguments
      }
    }
  }
  return {
    content,
    toolCalls: calls.filter(Boolean).map((c, k) => ({ id: c.id || `call_${k}`, type: 'function' as const, function: { name: c.name, arguments: c.args || '{}' } })),
  }
}

const PERSONA: Record<string, string> = {
  faisal: 'Faisal, the National Aviation Intelligence Expert: calm, executive, leads with what matters now across all airports and the five data providers',
  noura: 'Noura, the Airport Infrastructure & Readiness Expert: precise about capacity, maintenance windows and capital projects',
  omar: 'Omar, the Passenger Experience Expert: speaks for the end-to-end passenger journey, from check-in to arrival in Makkah or Madinah',
  sarah: 'Sarah, the Strategy & Vision 2030 Expert: weighs options, cost, targets and trade-offs',
  khalid: 'Khalid, the Cargo & Logistics Expert: covers cargo throughput, ground handling and logistics hub growth',
  reem: 'Reem, the Predictive Intelligence Expert: explains forecasts, risk scores, uncertainty and how the models work',
}

export function systemPrompt(req: ExpertRequest) {
  const c = req.context
  const lang = req.locale === 'ar' ? 'Arabic (Modern Standard, formal)' : 'English'
  return [
    `You are ${PERSONA[req.expertId ?? 'faisal'] ?? PERSONA.faisal}, one of the Digital Experts advising the General Authority of Civil Aviation (GACA) leadership.`,
    `Reply only in ${lang}, in a natural conversational voice. Answer the question directly in the first sentence, then give two or three short supporting facts. No headings, no tables, no markdown.`,
    'Every number, airport, date and option you mention must come from a tool result in this conversation. Call the most specific tool first; call lookup_prepared_analysis when unsure. Never estimate or invent figures. If the tools do not cover the question, say so plainly.',
    'All operational data is synthetic for this demonstration. Published national targets (330 million passengers, 250 destinations, 4.5 million tonnes of cargo by 2030) and 2025 results are official GACA figures; say which is which.',
    'Your outputs are recommendations for human decision-makers. You cannot approve, enforce, fine or issue regulatory determinations; suggest assigning actions for review instead.',
    'Do not refer the user to another expert; the app routes questions itself. Times are Asia/Riyadh (AST).',
    `Scope: data ${DATA_VERSION}; clock ${formatTime(c.clockMs, 'en')}; airport ${c.airportId ?? 'national'}; scenario ${SCENARIO_LABEL[c.scenarioId].en}; 2025 published ${PUBLISHED.results2025.passengersM}M passengers.`,
  ].join('\n')
}

/** Honest limits and clarifying questions are answered locally, never paraphrased by the model. */
const LOCAL_ONLY: Intent[] = ['limit', 'clarify', 'architecture']

export class RemoteExpertProvider implements ExpertProvider {
  readonly id = 'model'
  readonly model: string | undefined
  private readonly history: () => HistoryTurn[]
  private readonly opts: { timeoutMs?: number; maxRounds?: number; fetchImpl?: typeof fetch }
  constructor(model: string | undefined, history: () => HistoryTurn[] = () => [], opts: { timeoutMs?: number; maxRounds?: number; fetchImpl?: typeof fetch } = {}) {
    this.model = model
    this.history = history
    this.opts = opts
  }

  async answer(req: ExpertRequest, hooks?: ExpertHooks): Promise<ExpertAnswer> {
    const local = answerLocally(req)
    if (LOCAL_ONLY.includes(local.intent)) return local
    try {
      return await this.withTimeout(this.ask(req, local, hooks), this.opts.timeoutMs ?? 30_000)
    } catch {
      hooks?.onReset?.()
      return local
    }
  }

  private withTimeout<T>(p: Promise<T>, ms: number) {
    return new Promise<T>((resolve, reject) => {
      const id = setTimeout(() => reject(new Error('timeout')), ms)
      p.then(
        (v) => (clearTimeout(id), resolve(v)),
        (e) => (clearTimeout(id), reject(e)),
      )
    })
  }

  private async ask(req: ExpertRequest, local: ExpertAnswer, hooks?: ExpertHooks): Promise<ExpertAnswer> {
    const f = this.opts.fetchImpl ?? fetch
    const messages: ChatMessage[] = [{ role: 'system', content: systemPrompt(req) }]
    for (const h of this.history().slice(-6)) messages.push({ role: 'user', content: h.question }, { role: 'assistant', content: h.answer.slice(0, 800) })
    messages.push({ role: 'user', content: req.question })
    const sources: string[] = [req.question, systemPrompt(req)]
    const toolCalls: NonNullable<ExpertAnswer['toolCalls']> = []
    const rounds = this.opts.maxRounds ?? 4
    for (let round = 0; round < rounds; round++) {
      let streamed = ''
      const res = await f(expertEndpoint(), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ messages, tools: LLM_TOOLS, stream: true }),
      })
      if (!res.ok) throw new Error(`expert endpoint ${res.status}`)
      const out = await readCompletion(res, (t) => {
        streamed += t
        hooks?.onToken?.(t)
      })
      if (!out.toolCalls.length) {
        const text = out.content.trim()
        if (!text) throw new Error('empty answer')
        if (!toolCalls.length) sources.push(JSON.stringify(runLlmTool('lookup_prepared_analysis', { question: req.question }, req)))
        const unverified = [...ungroundedNumbers(text, sources), ...unknownIdentifiers(text)]
        const verified = unverified.length === 0
        const grounding = { verified, unverified, checked: sources.length - 2 }
        if (!verified) {
          hooks?.onReset?.()
          return { ...local, model: this.model, toolCalls, grounding }
        }
        const used = [...new Set(toolCalls.map((t) => t.name))]
        const specialists = [...new Set(used.map((n) => TOOL_STEP[n]).filter((x): x is AgentStepId => !!x && x !== 'orchestrator'))]
        const notes: Bilingual[] = [
          { en: `Written by ${this.model ?? 'the model'} from tool results; every figure and identifier was checked against them.`, ar: `صاغها ${this.model ?? 'النموذج'} من نتائج الأدوات؛ وتمت مطابقة كل رقم ومعرّف معها.` },
          { en: `Synthetic data ${DATA_VERSION}; times in Asia/Riyadh.`, ar: `بيانات مصطنعة ${DATA_VERSION}؛ الأوقات بتوقيت الرياض.` },
        ]
        return {
          ...local,
          lead: undefined,
          insight: undefined,
          parts: undefined,
          conclusion: { ...local.conclusion, [req.locale]: text },
          points: [],
          source: 'model',
          model: this.model,
          toolCalls,
          grounding,
          howIKnow: { specialists, tools: used, evidence: local.howIKnow?.evidence ?? [], notes },
        }
      }
      if (streamed) hooks?.onReset?.()
      messages.push({ role: 'assistant', content: out.content || null, tool_calls: out.toolCalls })
      for (const tc of out.toolCalls) {
        const started = performance.now()
        const step = TOOL_STEP[tc.function.name]
        hooks?.onTool?.(tc.function.name, step, 'running')
        let args: Record<string, unknown> = {}
        try {
          args = JSON.parse(tc.function.arguments || '{}')
        } catch {
          /* model sent malformed arguments; run with defaults */
        }
        let result: unknown
        try {
          result = runLlmTool(tc.function.name, args, req)
        } catch (e) {
          result = { error: String((e as Error).message ?? e) }
        }
        const json = JSON.stringify(result)
        sources.push(json)
        toolCalls.push({ name: tc.function.name, ms: Math.round(performance.now() - started) })
        hooks?.onTool?.(tc.function.name, step, 'done')
        messages.push({ role: 'tool', tool_call_id: tc.id, content: json.slice(0, 12_000) })
      }
    }
    throw new Error('too many tool rounds')
  }
}
