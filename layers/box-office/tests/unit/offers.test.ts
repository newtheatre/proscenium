// The total Choose tickets shows before holding: a code's or an automatic offer's saving on the
// dearest tickets first, as far as each saving's limit for one order goes.
import { describe, expect, it } from 'vitest'
import { estimatedTotal } from '../../app/utils/offers'

describe('the estimated total', () => {
  it('is the list prices where nothing is saved', () => {
    expect(estimatedTotal([{ full: 1200 }, { full: 800 }])).toBe(2000)
  })

  it('takes each saving off the dearest tickets first, up to its limit', () => {
    const offer = (full: number, off: number) => ({ full, with: full - off, by: 'Early bird', most: 2 })
    expect(estimatedTotal([offer(800, 100), offer(1200, 200), offer(1000, 150), { full: 500 }])).toBe(800 + 1000 + 1200 + 500 - 200 - 150)
  })

  it('counts each saving\'s limit apart from the others', () => {
    expect(estimatedTotal([
      { full: 1000, with: 500, by: 'CODE', most: 1 },
      { full: 1000, with: 500, by: 'CODE', most: 1 },
      { full: 800, with: 700, by: 'Matinee', most: null },
      { full: 800, with: 700, by: 'Matinee', most: null },
    ])).toBe(2000 - 500 + 1600 - 200)
  })
})
