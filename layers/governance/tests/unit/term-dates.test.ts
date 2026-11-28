// year-end-term-dates (test plan, terms and seats): the planned last day a new term takes (T4).
import { describe, expect, it } from 'vitest'
import { defaultEnd, lastYearEnd, mayBeOutOfDate } from '../../server/term-dates'

const yearEnd = { termRule: 'year_end' as const, termDays: null }

describe('a new term\'s planned last day (T4)', () => {
  it('runs a year-end term to the next year end', () => {
    expect(defaultEnd(yearEnd, '2026-08-01', '07-31')).toBe('2027-07-31')
    expect(defaultEnd(yearEnd, '2027-03-14', '07-31')).toBe('2027-07-31')
  })

  it('ends a year-end term started on the year end that same day', () => {
    expect(defaultEnd(yearEnd, '2027-07-31', '07-31')).toBe('2027-07-31')
  })

  it('never lands on 29 February', () => {
    for (const start of ['2027-03-01', '2028-02-28', '2028-02-29', '2028-03-01']) expect(defaultEnd(yearEnd, start, '07-31')).not.toMatch(/-02-29$/)
  })

  it('counts the first day in a term of days', () => {
    expect(defaultEnd({ termRule: 'days', termDays: 1 }, '2026-10-24', null)).toBe('2026-10-24')
    expect(defaultEnd({ termRule: 'days', termDays: 365 }, '2026-01-01', null)).toBe('2026-12-31')
  })

  it('leaves an open term without an end', () => {
    expect(defaultEnd({ termRule: 'open', termDays: null }, '2026-10-24', '07-31')).toBeNull()
  })
})

describe('whether the public page may be out of date (GV-05.3)', () => {
  it('finds the latest year end before the day', () => {
    expect(lastYearEnd('2026-08-15', '07-31')).toBe('2026-07-31')
    expect(lastYearEnd('2026-07-31', '07-31')).toBe('2025-07-31')
    expect(lastYearEnd('2026-03-01', '07-31')).toBe('2025-07-31')
  })

  it('says so only past the grace, and only until a term of the new year is recorded', () => {
    expect(mayBeOutOfDate('2026-08-30', '07-31', 30, '2025-08-01')).toBe(false)
    expect(mayBeOutOfDate('2026-08-31', '07-31', 30, '2025-08-01')).toBe(true)
    expect(mayBeOutOfDate('2026-08-31', '07-31', 30, '2026-08-01')).toBe(false)
    expect(mayBeOutOfDate('2026-08-31', '07-31', 30, null)).toBe(true)
  })
})
