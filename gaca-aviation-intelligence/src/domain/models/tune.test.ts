import { it } from 'vitest'
import { simulate, runScenario, optimize, uncertainty, NO_LEVERS } from './hajjModel'
it('tune', () => {
  const r = simulate(NO_LEVERS)
  console.log(r.days.map(d => `${d.date} dem ${d.demand} cap ${d.capacity} util ${(d.utilisation*100).toFixed(0)} wait ${d.peakWaitMin} over ${d.hoursOverStandard} onward ${d.peakOnwardWaitMin} rail ${d.railDemand}/${d.railSeats} bus ${d.busDemand}/${d.busSeats} gse ${d.peakGseUtil.toFixed(2)} pxi ${d.pxi}`).join('\n'))
  console.log('held', r.peakHeld, 'displaced', r.displaced, 'breach', r.firstBreachInHours, 'peakGap', r.peakGap, 'maxWait', r.maxWaitMin, 'aff', r.paxAffected, 'onward', r.maxOnwardWaitMin, 'pxi', r.minPxi)
  for (const s of ['airport','rail','coordinated'] as const) { const x = runScenario(s); console.log(s, 'wait', x.maxWaitMin, 'hrs', x.hoursOverStandard, 'aff', x.paxAffected, 'onward', x.maxOnwardWaitMin, 'pxi', x.minPxi, 'cost', x.costSarM, 'disp', x.displaced, 'breach', x.firstBreachInHours) }
  const t0 = Date.now(); const o = optimize(); console.log('opt', Date.now()-t0, 'ms', JSON.stringify(o.levers), 'wait', o.result.maxWaitMin, 'onward', o.result.maxOnwardWaitMin, 'cost', o.result.costSarM, 'aff', o.result.paxAffected, 'pxi', o.result.minPxi, o.evaluated)
  console.log(JSON.stringify(uncertainty()))
})
