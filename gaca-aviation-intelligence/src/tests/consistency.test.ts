import { describe, expect, it } from 'vitest'
import { AIRPORTS, SIM_TODAY } from '../data/aviation/master'
import { opsOn } from '../data/aviation/operations'
import { EXPERTS } from '../features/experts/catalog'
import { REPORT_PROMPTS, ROUTE_PROMPTS } from '../features/expert/ExpertPanel'
import { storyFacts } from '../domain/facts'
import { runScenario, scenarioLevers } from '../domain/models/hajjModel'
import { answerLocally, answerReport, classify, classifyReport, type ExpertRequest } from '../services/expert'
import { parseAirports } from '../services/nlu'
import { DEFAULT_CLOCK } from '../app/store'

const req = (question: string, locale: 'en' | 'ar' = 'en', expertId = 'faisal'): ExpertRequest => ({
  question,
  locale,
  expertId,
  context: { clockMs: DEFAULT_CLOCK, scenarioId: 'none', levers: scenarioLevers('none') },
})
const ops = opsOn(SIM_TODAY)
const cityOf = (id: string) => AIRPORTS.find((a) => a.id === id)!.city
const byDelays = [...ops].sort((a, b) => b.delayedDepartures - a.delayedDepartures)

describe('airport names are never read from ordinary words', () => {
  it.each(['Which airport has the most delays?', 'most delays airports', 'What is the number of flights?', 'How is the medical team doing?', 'Which airports have the most delays today?'])('"%s" names no airport', (q) => {
    expect(parseAirports(q)).toEqual([])
  })
  it('finds airports by full name', () => {
    for (const a of AIRPORTS) expect(parseAirports(`How is ${a.name.en} doing?`)).toContain(a.id)
  })
})

describe("Today's report assistant matches the report table", () => {
  const top = byDelays[0]
  it.each([
    ['Which airport has the most delays today?', 'en'],
    ['Which airports have the most delays?', 'en'],
    ['most delays airports', 'en'],
    ['Which airport needs attention?', 'en'],
    ['أي مطار لديه أكثر التأخيرات اليوم؟', 'ar'],
    ['وش أكثر مطار فيه تأخير؟', 'ar'],
  ] as const)('"%s" names the top row of the table', (q, l) => {
    const a = answerReport(req(q, l))
    expect(a.conclusion[l]).toContain(cityOf(top.airportId)[l])
    expect(a.conclusion[l]).toContain(String(top.delayedDepartures))
  })
  it('ranks by on-time performance, cancellations and passengers when asked', () => {
    const big = ops.filter((o) => o.scheduledFlights >= 50)
    const worstOtp = [...big].sort((a, b) => a.otp - b.otp)[0]
    expect(answerReport(req('Which airport has the worst on-time performance?')).conclusion.en).toContain(cityOf(worstOtp.airportId).en)
    const mostCx = [...ops].sort((a, b) => b.cancellations - a.cancellations)[0]
    expect(answerReport(req('Which airport has the most cancellations?')).conclusion.en).toContain(`${mostCx.cancellations} cancellations`)
    const mostPax = [...ops].sort((a, b) => b.pax - a.pax)[0]
    expect(answerReport(req('Top airports by passengers today')).conclusion.en).toContain(cityOf(mostPax.airportId).en)
  })
  it('totals match the KPI tiles', () => {
    const f = storyFacts()
    const t = answerReport(req('How many flights today?')).conclusion.en
    expect(t).toContain(f.nationalToday.flights.toLocaleString('en-US'))
    expect(t).toContain(f.nationalToday.delayed.toLocaleString('en-US'))
    expect(t).toContain(f.nationalToday.pax.toLocaleString('en-US'))
  })
  it('compares two airports when asked', () => {
    const a = answerReport(req('Compare Riyadh and Jeddah'))
    expect(a.points.map((p) => p.en).join(' ')).toMatch(/Riyadh.*Jeddah/)
  })
  it('every suggested report question is understood', () => {
    for (const q of REPORT_PROMPTS) expect(classifyReport(q.en)).toBe(classifyReport(q.ar))
  })
})

describe('expert answers agree with the screens', () => {
  const f = storyFacts()
  it('delays questions in the experts view give the same leader as the report', () => {
    for (const q of ['Which airport has the most delays today?', 'most delays airports', 'أي مطار لديه أكثر التأخيرات اليوم؟']) {
      const l = /[ء-ي]/.test(q) ? 'ar' : 'en'
      const a = answerLocally(req(q, l))
      expect(a.intent).toBe('delays_today')
      expect(a.conclusion[l]).toContain(cityOf(f.reportTop.airportId)[l])
      expect(a.conclusion[l]).toContain(String(f.reportTop.delayed))
      expect(a.conclusion[l]).toContain(String(f.breachInHours))
    }
  })
  it('breach timing, peak and scenario figures match storyFacts', () => {
    const risks = answerLocally(req('When will Jeddah breach capacity?')).conclusion.en
    expect(risks).toContain(`${f.breachInHours} hours`)
    expect(risks).toContain(f.peakGap.toLocaleString('en-US'))
    const combo = answerLocally(req('What is the best combination of feasible interventions?')).conclusion.en
    expect(combo).toContain(`${f.scenarios.optimized.maxWaitMin} minutes`)
    expect(combo).toContain(`SAR ${f.scenarios.optimized.costSarM}M`)
    expect(combo).toContain(`${runScenario('optimized').stakeholders.length} organisations`)
    const cmp = answerLocally(req('Compare airport-only, rail-only and coordinated interventions')).conclusion.en
    expect(cmp).toContain(`${f.scenarios.airport.maxOnwardWaitMin} minutes`)
    expect(cmp).toContain(`${f.scenarios.coordinated.maxWaitMin} minutes`)
  })
  it('the conventional report leader is not the risk leader', () => {
    expect(f.reportTop.airportId).toBe(byDelays[0].airportId)
    expect(f.riskTop.airportId).not.toBe(f.reportTop.airportId)
  })
})

describe('every question the app suggests is understood', () => {
  const suggested = [...Object.values(ROUTE_PROMPTS).flat(), ...EXPERTS.flatMap((e) => e.starters ?? [])]
  const followUps = EXPERTS.flatMap((e) => (e.starters ?? []).flatMap((s) => answerLocally(req(s.en, 'en', e.id)).followUps ?? []))
  it.each([...suggested, ...followUps].map((q) => [q.en, q] as const))('"%s"', (_, q) => {
    for (const l of ['en', 'ar'] as const) expect(['unknown', 'clarify', 'limit']).not.toContain(classify(q[l]))
  })
  it('common free-form questions are understood', () => {
    for (const q of ['What is the cost of the plan?', 'Who needs to approve?', 'Is this real data?', 'What happens if demand rises 10%?', 'What if we add 600 buses?', 'كم تكلفة الخطة؟', 'متى تتجاوز جدة طاقتها؟'])
      expect(['unknown', 'clarify', 'limit']).not.toContain(classify(q))
  })
})
