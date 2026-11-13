import { composeAnswer } from './compose'
import { SNAPSHOT } from '../data/snapshot'
import { IDX } from '../domain/network'
import { formatTime } from '../domain/time'
import { answerLocally, type ExpertAnswer, type ExpertHooks, type ExpertProvider, type ExpertRequest } from './expert'
import { LLM_TOOLS, TOOL_STEP, runLlmTool, ungroundedNumbers } from './llmTools'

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

export function systemPrompt(req: ExpertRequest) {
  const c = req.context
  const ss = c.substationId ? IDX.substation.get(c.substationId) : undefined
  const region = c.regionId ? SNAPSHOT.regions.find((r) => r.id === c.regionId) : undefined
  const lang = req.locale === 'ar' ? 'Arabic (Modern Standard, formal)' : 'English'
  return [
    'You are the Grid & Operations Digital Expert, advising utility executives on outages, substations, customer impact and restoration.',
    `Reply only in ${lang}. Lead with the conclusion in one sentence, then at most three short supporting sentences. No headings, no tables, no markdown.`,
    'Every number, asset, time and option you mention must come from a tool result in this conversation. Call tools first; never estimate or invent figures. If the tools do not cover the question, say so plainly.',
    'Describe causes as a "suspected driver" unless the tool says the driver is confirmed. Never give probabilities, confidence percentages, SAIDI or SAIFI. Transformer ratings are MVA; convert to MW only with the stated 0.95 power factor.',
    'Load-transfer figures are indicative, not switching plans. You cannot operate breakers, switch, dispatch crews or contact customers; suggest assigning actions for operational review instead.',
    'All times are Asia/Riyadh (AST).',
    `Current scope: snapshot ${SNAPSHOT.version}; clock ${formatTime(c.clockMs, 'en')}; region ${region?.name.en ?? 'national'}; substation ${ss ? `${ss.id} ${ss.name.en}` : 'none'}; incident ${c.incidentId ?? 'none'}; budget SAR ${c.budgetSarM}M; window ${c.windowHours} h; demand +${c.demandGrowthPct}%.`,
  ].join('\n')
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
    try {
      return await this.withTimeout(this.ask(req, local, hooks), this.opts.timeoutMs ?? 30_000)
    } catch {
      hooks?.onReset?.()
      return composeAnswer({ ...local, source: 'local' }, req)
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
    for (const h of this.history().slice(-3)) {
      messages.push({ role: 'user', content: h.question }, { role: 'assistant', content: h.answer })
    }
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
        const unverified = ungroundedNumbers(text, sources)
        const verified = unverified.length === 0
        if (!verified) hooks?.onReset?.()
        return {
          ...local,
          conclusion: verified ? { ...local.conclusion, [req.locale]: text } : local.conclusion,
          points: verified ? [] : local.points,
          source: verified ? 'model' : 'local',
          model: this.model,
          toolCalls,
          grounding: { verified, unverified, checked: sources.length - 2 },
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
