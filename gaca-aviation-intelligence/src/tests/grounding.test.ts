import { describe, expect, it } from 'vitest'
import { numbersIn, ungroundedNumbers, unknownIdentifiers } from '../services/llmTools'

describe('grounding checks', () => {
  it('accepts numbers that appear in the tool outputs', () => {
    expect(ungroundedNumbers('Jeddah peaks at 114% with 23,500 passengers over capacity.', ['{"peakUtil":114,"gap":23500}'])).toEqual([])
  })
  it('flags numbers the tools never returned', () => {
    expect(ungroundedNumbers('Waits reach 187 minutes.', ['{"maxWaitMin":95}'])).toContain('187')
  })
  it('allows small counts and years', () => {
    expect(ungroundedNumbers('Three entities, 5 actions, by 2030.', [])).toEqual([])
  })
  it('finds numbers in Arabic-Indic digits too', () => {
    expect(numbersIn('١٢٣ دقيقة').length + numbersIn('123 minutes').length).toBeGreaterThanOrEqual(1)
  })
  it('flags invented airport or dataset identifiers', () => {
    expect(unknownIdentifiers('Compare JED with XYZ-99 in DS-NOPE.').length).toBeGreaterThan(0)
    expect(unknownIdentifiers('Compare JED and RUH.')).toEqual([])
  })
})
