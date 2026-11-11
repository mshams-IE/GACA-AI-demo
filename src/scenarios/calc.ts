import { saudiRegions } from '../data/regions'
import type { ScenarioState } from '../store/appStore'

export function regionMetrics(scenario: ScenarioState) {
  const region = saudiRegions.find((r) => r.id === scenario.selectedRegionId) ?? saudiRegions[0]
  const peakMw = region.demandMw * (1 + scenario.demandGrowthPct / 100)
  const saidiAfter = region.saidi * (1 - Math.min(0.18, scenario.interventionBudgetM / 400))
  const loadPct = Math.min(99, 78 + scenario.demandGrowthPct * 2.4)
  return { region, peakMw, saidiAfter, loadPct }
}

export function customerBillDelta(scenario: ScenarioState) {
  return 12 + scenario.billTariffAdjPct * 0.55 + scenario.demandGrowthPct * 0.2
}

export function evCandidates(scenario: ScenarioState) {
  return Math.round(8 + scenario.evScreeningRadius / 2.5)
}
