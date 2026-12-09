import { it } from 'vitest'
import { nationalProjection, airportOutlook, nationalCapacity, cargoProjection, backtest } from './forecast'
import { annualPax } from '../../data/aviation/monthly'
import { OPS, opsOn } from '../../data/aviation/operations'
it('tune2', () => {
  console.log(JSON.stringify(annualPax()))
  const p = nationalProjection()
  console.log('mape', backtest().mape, 'growth', p.fit.annualGrowth, 'sd', p.fit.residualSd)
  console.log(p.years.map(y => `${y.year} ${((y.actual ?? y.p50!)/1e6).toFixed(1)} ${y.p10? (y.p10/1e6).toFixed(1)+'-'+(y.p90!/1e6).toFixed(1):''}`).join(' | '))
  console.log('req', p.requiredCagr)
  console.log(airportOutlook().slice(0,10).map(a => `${a.airportId} g${(a.growth*100).toFixed(1)} u26 ${(a.utilisation2026*100).toFixed(0)} u30 ${(a.utilisation2030*100).toFixed(0)} breach ${a.breachYear}`).join('\n'))
  console.log(JSON.stringify(nationalCapacity().map(x => [x.year, Math.round(x.capacity/1e6), Math.round(x.demand/1e6), Math.round(x.served/1e6)])))
  const c = cargoProjection(); console.log('cargo', JSON.stringify(c.years.map(y=>[y.year, Math.round((y.actual??y.p50!)/1e3)])), c.growth, c.requiredCagr)
  console.log(opsOn('2027-05-02').sort((a,b)=>b.delayedDepartures-a.delayedDepartures).slice(0,6).map(o=>`${o.airportId} fl ${o.scheduledFlights} del ${o.delayedDepartures} otp ${o.otp} util ${(o.pax/o.capacity*100).toFixed(0)} pxi ${o.pxi} cx ${o.cancellations}`).join('\n'))
  console.log(OPS.length)
})
