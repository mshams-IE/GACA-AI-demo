import { describe, expect, it } from 'vitest'
import { SNAPSHOT } from '../../data/snapshot'
import { opDay, rankedOffices, TODAY } from '../../data/synthetic/day'
import { evaluatePlan } from '../../domain/planning'
import { toMs } from '../../domain/time'
import { secondTrip } from '../../domain/whatif'
import type { ExpertRequest } from '../../services/expert'
import { answerOffice, classifyOffice, isOfficeQuestion } from '../../services/officeAnswers'
import { answerReport } from '../../services/reportAnswers'
import { loopPlan, parseKiosk } from './kiosk'
import { cuesOf, narrationOf, STORIES, storyById, storyFacts } from './story'

const clockMs = toMs(SNAPSHOT.defaultClockUtc)
const n = (v: number) => v.toLocaleString('en-US')
const req = (question: string, expertId = 'grid', locale: 'en' | 'ar' = 'en'): ExpertRequest => ({
  question,
  locale,
  expertId,
  turn: 1,
  context: { clockMs, window: 'today', budgetSarM: 5, windowHours: 12, demandGrowthPct: 0 },
})

describe('presenter narration', () => {
  it('quotes figures that match the domain functions the screens use', () => {
    const f = storyFacts()
    const D = opDay(clockMs)
    expect(f.countLeader.name.en).toBe(rankedOffices(D, TODAY)[0].name.en)
    expect(f.minutesLeader.name.en).toBe(rankedOffices(D, TODAY, 'minutes')[0].name.en)
    // The opening contrast only holds while the count leader and the customer-minutes leader differ.
    expect(f.countLeader.name.en).not.toBe(f.minutesLeader.name.en)

    const riyadh = storyById('riyadh').steps
    const text = (i: number) => narrationOf(riyadh[i]).en
    expect(text(0)).toContain(`${f.countLeader.name.en} leads with ${n(f.countLeader.tally.outages)} outages`)
    expect(text(1)).toContain(`${n(f.minutesLeader.tally.customersOff)} customers are still off`)
    expect(text(2)).toContain(`${n(SNAPSHOT.stressEvents[0].demandIncreaseMw)} MW above forecast`)

    const p5 = evaluatePlan({ incidentId: 'INC-RYD-0812-01', budgetSarM: 5, windowHours: 12, demandGrowthPct: 0, clockMs })
    expect(text(7)).toContain(`restores all ${n(p5.plan.restoredInWindow)} interrupted connections`)
    expect(p5.plan.restoredInWindow).toBe(p5.totalInterrupted)

    const st = secondTrip({ incidentId: 'INC-RYD-0812-01', clockMs, demandGrowthPct: 0, ambientDeltaC: 0 })!
    expect(text(8)).toContain(`${n(st.addedConnections)} more connections`)
  })

  it('has complete narration in both languages for every step of every story', () => {
    for (const s of STORIES)
      for (const step of s.steps) {
        const nar = narrationOf(step)
        for (const l of ['en', 'ar'] as const) {
          expect(nar[l].length, `${s.id}: ${step.title.en}`).toBeGreaterThan(20)
          expect(nar[l]).not.toMatch(/undefined|NaN|\[object/)
        }
        expect(step.title.ar).toBeTruthy()
        expect(cuesOf(step)[0].atMs).toBe(0)
        for (const c of cuesOf(step)) expect(c.atMs).toBeLessThan(step.durationMs)
      }
  })
})

describe('story questions', () => {
  it('answers the opening question from the report: the count leader', () => {
    const f = storyFacts()
    for (const [q, l] of [['Which office has the most outages today?', 'en'], ['أي مكتب لديه أكثر الانقطاعات اليوم؟', 'ar']] as const) {
      const a = answerReport(req(q, 'grid', l))
      expect(a.conclusion.en, q).toContain(f.countLeader.name.en)
    }
  })

  it('routes the Al Khobar questions to the office records, in English and Arabic', () => {
    const cases: [string, string, string][] = [
      ['Why does Al Khobar keep tripping?', 'لماذا يتكرر الفصل في الخبر؟', 'asset'],
      ['What would it cost to fix Al Khobar?', 'كم تكلفة معالجة الخبر؟', 'planning'],
      ['Compare Al Khobar and Riyadh North', 'قارن الخبر وشمال الرياض', 'grid'],
    ]
    for (const [en, ar, expert] of cases) {
      expect(isOfficeQuestion(en), en).toBe(true)
      expect(isOfficeQuestion(ar), ar).toBe(true)
      expect(classifyOffice(ar, expert), ar).toEqual(classifyOffice(en, expert))
      const a = answerOffice(req(ar, expert, 'ar'))
      expect(a.conclusion.ar.length, ar).toBeGreaterThan(20)
    }
  })
})

describe('kiosk settings', () => {
  it('is off without the flag and has defaults with it', () => {
    expect(parseKiosk(new URLSearchParams(''))).toBeUndefined()
    expect(parseKiosk(new URLSearchParams('kiosk=0'))).toBeUndefined()
    expect(parseKiosk(new URLSearchParams('kiosk=1'))).toEqual({ stories: ['riyadh', 'khobar'], langs: ['ar', 'en'], voice: false, idleMs: 60_000, reloadEvery: 10, tourScale: 1 })
  })

  it('reads stories, languages and limits, and ignores what it does not know', () => {
    const k = parseKiosk(new URLSearchParams('kiosk=1&stories=jeddah,nope,abha&langs=en,fr&voice=1&idle=2&reload=0&tour=0.2'))!
    expect(k).toEqual({ stories: ['jeddah', 'abha'], langs: ['en'], voice: true, idleMs: 5_000, reloadEvery: 0, tourScale: 0.2 })
  })

  it('plays every story once per language before the next language', () => {
    const cfg = { stories: ['riyadh', 'khobar'], langs: ['ar', 'en'] as ('ar' | 'en')[] }
    expect([0, 1, 2, 3, 4].map((i) => loopPlan(cfg, i))).toEqual([
      { storyId: 'riyadh', locale: 'ar' },
      { storyId: 'khobar', locale: 'ar' },
      { storyId: 'riyadh', locale: 'en' },
      { storyId: 'khobar', locale: 'en' },
      { storyId: 'riyadh', locale: 'ar' },
    ])
  })
})
