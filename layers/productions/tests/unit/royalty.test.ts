// Part 8: the royalty rounds each performance half up, then sums; a minimum is per performance.
import { describe, expect, it } from 'vitest'
import { royaltyFor, royaltyTotal } from '../../server/royalty'

const royalty = { feeBasis: 'royalty' as const, flatMinor: null, royaltyBp: 1250, minimumMinor: null }

describe('royalty', () => {
  it('rounds each performance half up to the minor unit', () => {
    expect(royaltyFor(royalty, 1004)).toBe(126)
    expect(royaltyFor(royalty, 1003)).toBe(125)
    expect(royaltyTotal(royalty, [1004, 1004])).toBe(252)
  })
  it('takes the larger of the share and the minimum, per performance', () => {
    const withMinimum = { ...royalty, feeBasis: 'royalty-with-minimum' as const, minimumMinor: 5000 }
    expect(royaltyTotal(withMinimum, [100_000, 10_000])).toBe(12_500 + 5000)
  })
  it('charges a flat fee for each performance, needing no figure', () => {
    expect(royaltyTotal({ ...royalty, feeBasis: 'per-performance', flatMinor: 7500 }, [null, null, null])).toBe(22_500)
  })
  it('is unknown while a figure is missing', () => {
    expect(royaltyTotal(royalty, [1000, null])).toBeNull()
  })
})
