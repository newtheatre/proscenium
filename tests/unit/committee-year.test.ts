// The committee-year breakdown key (Reports data model, time keys): the year's first day, worked out
// from the year end, so two modules' figures line up by committee year.
import { describe, expect, it } from 'vitest'
import { committeeYearKey } from '../../layers/core/kit/measures'
import { committeeYearLabel } from '../../layers/reports/shared/table'

describe('the committee-year key', () => {
  it('is the first day of the committee year a date falls in', () => {
    expect(committeeYearKey('2026-11-30', '07-31')).toBe('2026-08-01')
    expect(committeeYearKey('2026-08-01', '07-31')).toBe('2026-08-01')
    expect(committeeYearKey('2026-07-31', '07-31')).toBe('2025-08-01')
    expect(committeeYearKey('2027-01-01', '07-31')).toBe('2026-08-01')
  })

  it('is the first of January when the year ends on the last day of December', () => {
    expect(committeeYearKey('2026-12-31', '12-31')).toBe('2026-01-01')
    expect(committeeYearKey('2027-01-01', '12-31')).toBe('2027-01-01')
  })

  it('reads as the two calendar years it spans, or one', () => {
    expect(committeeYearLabel('2026-08-01')).toBe('2026/27')
    expect(committeeYearLabel('2099-08-01')).toBe('2099/00')
    expect(committeeYearLabel('2026-01-01')).toBe('2026')
  })
})
