// A renewal's term (part 3): the day after the last one ends, as long, in whole months where it was.
import { describe, expect, it } from 'vitest'
import { nextTerm } from '../../server/sponsorship-dates'

describe('nextTerm', () => {
  it('keeps a year a year across a leap day', () => {
    expect(nextTerm('2026-09-01', '2027-08-31')).toEqual({ startsOn: '2027-09-01', endsOn: '2028-08-31' })
    expect(nextTerm('2027-03-01', '2028-02-29')).toEqual({ startsOn: '2028-03-01', endsOn: '2029-02-28' })
  })

  it('keeps whole months, and counts days otherwise', () => {
    expect(nextTerm('2027-01-01', '2027-06-30')).toEqual({ startsOn: '2027-07-01', endsOn: '2027-12-31' })
    expect(nextTerm('2027-01-10', '2027-01-20')).toEqual({ startsOn: '2027-01-21', endsOn: '2027-01-31' })
  })
})
