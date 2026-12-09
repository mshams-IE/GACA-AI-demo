import { it } from 'vitest'
import { riskRanking, conventionalRanking } from './risk'
it('tune3', () => {
  console.log(riskRanking().slice(0,8).map(r => `${r.airportId} ${r.score} [${r.contributions.map(c=>c.factor[0]+c.points).join(' ')}] util ${r.todayUtil.toFixed(2)}->${r.peakUtil.toFixed(2)} del ${r.todayDelayed}`).join('\n'))
  console.log(conventionalRanking().slice(0,4).map(r=>r.airportId).join(','))
})
