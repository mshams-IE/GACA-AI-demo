import { describe, expect, it } from 'vitest'
import { EXPERTS } from '../features/experts/catalog'
import { answerLocally, classify, type ExpertRequest } from '../services/expert'
import { unknownIdentifiers } from '../services/llmTools'
import { scenarioLevers } from '../domain/models/hajjModel'
import { DEFAULT_CLOCK } from '../app/store'

const req = (question: string, locale: 'en' | 'ar', expertId = 'faisal'): ExpertRequest => ({
  question,
  locale,
  expertId,
  context: { clockMs: DEFAULT_CLOCK, scenarioId: 'none', levers: scenarioLevers('none') },
})

/** Every question the brief lists, as each expert's starters, in both languages. */
const BANK = EXPERTS.flatMap((e) => (e.starters ?? []).map((q) => ({ expert: e.id, q })))

describe('question bank', () => {
  it('covers every expert', () => {
    expect(new Set(BANK.map((b) => b.expert)).size).toBe(EXPERTS.length)
  })

  it.each(BANK.map((b) => [b.q.en, b]))('understands "%s" in English and Arabic alike', (_, b) => {
    const en = classify(b.q.en)
    const ar = classify(b.q.ar)
    expect(['unknown', 'clarify', 'limit']).not.toContain(en)
    expect(ar).toBe(en)
  })

  it.each(BANK.map((b) => [b.q.en, b]))('answers "%s" with known identifiers only', (_, b) => {
    for (const locale of ['en', 'ar'] as const) {
      const a = answerLocally(req(b.q[locale], locale, b.expert))
      expect(a.conclusion[locale].length).toBeGreaterThan(20)
      expect(unknownIdentifiers([a.conclusion.en, ...a.points.map((p) => p.en)].join(' '))).toEqual([])
    }
  })
})
