import { describe, expect, it } from 'vitest'
import { meetsStandards, optimize, runScenario, simulate, NO_LEVERS } from '../domain/models/hajjModel'
import { storyFacts } from '../domain/facts'
import { riskRanking, conventionalRanking } from '../domain/models/risk'

describe('Hajj queue model', () => {
  const none = runScenario('none')
  const airport = runScenario('airport')
  const rail = runScenario('rail')
  const coordinated = runScenario('coordinated')
  const optimized = runScenario('optimized')

  it('is deterministic', () => {
    expect(simulate(NO_LEVERS).maxWaitMin).toBe(simulate(NO_LEVERS).maxWaitMin)
  })

  it('breaches Jeddah capacity about 72 hours ahead without action', () => {
    expect(none.firstBreachInHours).toBeGreaterThanOrEqual(60)
    expect(none.firstBreachInHours).toBeLessThanOrEqual(84)
    expect(none.peakUtilisation).toBeGreaterThan(1)
    expect(meetsStandards(none)).toBe(false)
  })

  it('orders the scenarios: none worst, single-entity partial, coordinated and optimised best', () => {
    expect(airport.maxWaitMin).toBeLessThan(none.maxWaitMin)
    // Airport measures alone push the queue to the kerb; rail alone cannot help while the terminal is the bottleneck.
    expect(airport.maxOnwardWaitMin).toBeGreaterThan(none.maxOnwardWaitMin)
    expect(rail.maxWaitMin).toBe(none.maxWaitMin)
    expect(meetsStandards(airport)).toBe(false)
    expect(meetsStandards(rail)).toBe(false)
    expect(coordinated.maxWaitMin).toBeLessThan(Math.min(airport.maxWaitMin, rail.maxWaitMin))
  })

  it('finds an optimised plan that meets both standards at no more cost than coordinated', () => {
    expect(meetsStandards(optimized)).toBe(true)
    expect(optimized.costSarM).toBeLessThanOrEqual(coordinated.costSarM)
    expect(optimize().evaluated).toBeGreaterThan(100)
  })

  it('a demand shock makes things worse', () => {
    expect(simulate({ ...NO_LEVERS, demandShockPct: 10 }).maxWaitMin).toBeGreaterThan(none.maxWaitMin)
  })
})

describe('risk and the report disagree', () => {
  it('the conventional report leads with an airport other than Jeddah; the risk score leads with Jeddah', () => {
    expect(conventionalRanking()[0].airportId).not.toBe('JED')
    expect(riskRanking()[0].airportId).toBe('JED')
  })
})

describe('storyFacts', () => {
  const f = storyFacts()
  it('is internally consistent with the models', () => {
    expect(f.riskTop.airportId).toBe('JED')
    expect(f.reportTop.airportId).toBe(conventionalRanking()[0].airportId)
    expect(f.breachInHours).toBe(runScenario('none').firstBreachInHours)
    expect(f.scenarios.optimized.meets).toBe(true)
    expect(f.scenarios.none.meets).toBe(false)
    expect(f.breachDate).toMatch(/^2027-05-\d\d$/)
    expect(f.elevatedAirports).toBeGreaterThanOrEqual(1)
  })
  it('keeps published targets apart from synthetic projections', () => {
    expect(f.target2030M).toBe(330)
    expect(f.cargoTargetMt).toBe(4.5)
    expect(f.projected2030M).not.toBe(f.target2030M)
  })
})
