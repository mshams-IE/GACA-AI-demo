import { describe, expect, it } from 'vitest'
import { SNAPSHOT } from '../data/snapshot'
import { toMs } from '../domain/time'
import type { ExpertContext, ExpertRequest } from './expert'
import { LLM_TOOLS, numbersIn, runLlmTool, TOOL_STEP, ungroundedNumbers } from './llmTools'
import { RemoteExpertProvider } from './remoteExpert'

const ctx: ExpertContext = { clockMs: toMs(SNAPSHOT.defaultClockUtc), window: 'today', budgetSarM: 5, windowHours: 12, demandGrowthPct: 0 }
const req = (question: string, locale: 'en' | 'ar' = 'en'): ExpertRequest => ({ question, locale, context: ctx })

function sse(chunks: object[]) {
  const body = chunks.map((c) => `data: ${JSON.stringify(c)}\n\n`).join('') + 'data: [DONE]\n\n'
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } })
}
const textChunks = (text: string) => text.match(/.{1,12}/gs)!.map((t) => ({ choices: [{ delta: { content: t } }] }))
const toolChunk = (name: string, args: object) => ({ choices: [{ delta: { tool_calls: [{ index: 0, id: 'call_1', type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }] })

function scripted(responses: Response[]) {
  const bodies: { messages: { role: string; content: string | null }[] }[] = []
  const fetchImpl = (async (_url: unknown, init?: RequestInit) => {
    bodies.push(JSON.parse(String(init?.body)))
    const r = responses.shift()
    if (!r) throw new Error('no more responses')
    return r
  }) as typeof fetch
  return { fetchImpl, bodies }
}

describe('model tools', () => {
  it('maps every tool to an agent step and runs it against the snapshot', () => {
    for (const t of LLM_TOOLS) {
      expect(TOOL_STEP[t.function.name], t.function.name).toBeDefined()
      const args = t.function.name === 'get_substation' ? { substation_id: 'SS-RYD-247' } : t.function.name === 'lookup_prepared_analysis' ? { question: 'What happened?' } : {}
      const out = runLlmTool(t.function.name, args, req('x'))
      expect(JSON.stringify(out).length).toBeGreaterThan(20)
      expect(out).not.toHaveProperty('error')
    }
  })

  it('clamps model-provided arguments to the planning ranges', () => {
    const out = runLlmTool('evaluate_restoration_options', { budget_sar_m: 500, window_hours: 99 }, req('x')) as { budgetSarM: number; windowHours: number }
    expect(out.budgetSarM).toBe(10)
    expect(out.windowHours).toBe(12)
  })
})

describe('grounding check', () => {
  it('reads Arabic digits and thousands separators', () => {
    expect(numbersIn('١٣٬٠٣٢ and 13,032 and 4.5')).toEqual(['13032', '13032', '4.5'])
  })

  it('flags figures absent from tool output and accepts rounded ones', () => {
    const sources = [JSON.stringify({ interrupted: 13032, cost: 4.62 })]
    expect(ungroundedNumbers('13,032 connections, about 13.0k, SAR 4.6M', sources)).toEqual([])
    expect(ungroundedNumbers('roughly 20,000 connections', sources)).toEqual(['20000'])
    expect(ungroundedNumbers('3 feeders over 2 options', sources)).toEqual([])
    expect(ungroundedNumbers('North Riyadh 247 (SS-RYD-247, TX-RYD-247-A) has 13,032', sources)).toEqual([])
  })
})

describe('remote expert provider', () => {
  it('runs tool calls, streams the answer and verifies every figure', async () => {
    const impact = runLlmTool('calculate_customer_impact', {}, req('x'))
    const figure = numbersIn(JSON.stringify(impact)).map(Number).find((n) => n > 1000)!
    const { fetchImpl, bodies } = scripted([sse([toolChunk('calculate_customer_impact', {})]), sse(textChunks(`About ${figure.toLocaleString('en-US')} connections are interrupted.`))])
    const tokens: string[] = []
    const tools: string[] = []
    const p = new RemoteExpertProvider('test-model', () => [], { fetchImpl })
    const a = await p.answer(req('How many customers are affected?'), { onToken: (t) => tokens.push(t), onTool: (n, _s, st) => st === 'done' && tools.push(n) })
    expect(a.source).toBe('model')
    expect(a.grounding?.verified).toBe(true)
    expect(a.conclusion.en).toContain(figure.toLocaleString('en-US'))
    expect(a.metrics.length).toBeGreaterThan(0)
    expect(tools).toEqual(['calculate_customer_impact'])
    expect(tokens.join('')).toContain('connections')
    expect(bodies[1].messages.some((m) => m.role === 'tool')).toBe(true)
  })

  it('falls back to the local answer when the model invents a figure', async () => {
    const { fetchImpl } = scripted([sse(textChunks('Exactly 987,654 customers are out.'))])
    let resets = 0
    const a = await new RemoteExpertProvider('m', () => [], { fetchImpl }).answer(req('How many customers are affected?'), { onReset: () => resets++ })
    expect(a.source).toBe('local')
    expect(a.grounding?.verified).toBe(false)
    expect(a.grounding?.unverified).toContain('987654')
    expect(a.conclusion.en).not.toContain('987')
    expect(resets).toBeGreaterThan(0)
  })

  it('falls back when the endpoint fails or times out', async () => {
    const failing = (async () => new Response('{}', { status: 502 })) as typeof fetch
    expect((await new RemoteExpertProvider('m', () => [], { fetchImpl: failing }).answer(req('What happened?'))).source).toBe('local')
    const hanging = (() => new Promise<Response>(() => {})) as typeof fetch
    expect((await new RemoteExpertProvider('m', () => [], { fetchImpl: hanging, timeoutMs: 30 }).answer(req('What happened?'))).source).toBe('local')
  })

  it('keeps the Arabic conclusion in Arabic', async () => {
    const { fetchImpl } = scripted([sse(textChunks('الحادثة الرئيسية في الرياض.'))])
    const a = await new RemoteExpertProvider('m', () => [], { fetchImpl }).answer(req('ماذا حدث؟', 'ar'))
    expect(a.source).toBe('model')
    expect(a.conclusion.ar).toBe('الحادثة الرئيسية في الرياض.')
    expect(a.conclusion.en.length).toBeGreaterThan(0)
  })
})
