import { describe, expect, it } from 'vitest'
import { SNAPSHOT } from '../data/operationalSnapshot'
import { interruptedCustomers, restorationProgress } from './analytics'

describe('interruptedCustomers', () => {
  it('deduplicates customer groups', () => {
    const { connections, groups } = interruptedCustomers(
      SNAPSHOT,
      SNAPSHOT.simClockUtc,
      ['INC-RYD-2025-0814'],
    )
    expect(groups.length).toBe(3)
    expect(connections).toBe(4200 + 3100 + 1)
  })
})

describe('restorationProgress', () => {
  it('starts at zero restored when all still interrupted', () => {
    const p = restorationProgress(SNAPSHOT, 'INC-RYD-2025-0814', SNAPSHOT.simClockUtc)
    expect(p.initial).toBeGreaterThan(0)
    expect(p.restored).toBe(0)
    expect(p.pct).toBe(0)
  })
})
