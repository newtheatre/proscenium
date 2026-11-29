// The grid's rows and weeks (part 5, S1): rows start on the step from midnight, and a week starts on Monday.
import { describe, expect, it } from 'vitest'
import { mondayOf, rowStarts } from '../../shared/grid'

describe('the grid', () => {
  it('starts a row every step from midnight, and finds the Monday of any day', () => {
    expect(rowStarts(360)).toEqual([0, 360, 720, 1080])
    expect([mondayOf('2026-12-06'), mondayOf('2026-12-07'), mondayOf('2027-01-01')]).toEqual(['2026-11-30', '2026-12-07', '2026-12-28'])
  })
})
