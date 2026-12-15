// Periods line up with the financial year and follow on from one another.
import { describe, expect, it } from 'vitest'
import { periodContaining, periodLabel } from '../../server/periods'
import { periodName } from '../../shared/periods'
import { taxRate } from '../../shared/tax'

describe('periodContaining', () => {
  it('gives calendar months when the year starts on the first of a month', () => {
    expect(periodContaining('2026-11-16', 1, '08-01')).toEqual({ startsOn: '2026-11-01', endsOn: '2026-11-30' })
    expect(periodContaining('2028-02-29', 1, '08-01')).toEqual({ startsOn: '2028-02-01', endsOn: '2028-02-29' })
  })

  it('aligns quarters to the year\'s start', () => {
    expect(periodContaining('2026-11-16', 3, '08-01')).toEqual({ startsOn: '2026-11-01', endsOn: '2027-01-31' })
    expect(periodContaining('2026-10-31', 3, '08-01')).toEqual({ startsOn: '2026-08-01', endsOn: '2026-10-31' })
    expect(periodContaining('2027-01-05', 3, '01-01')).toEqual({ startsOn: '2027-01-01', endsOn: '2027-03-31' })
  })

  it('runs from the year\'s start day when it is not the first', () => {
    expect(periodContaining('2026-04-05', 1, '04-06')).toEqual({ startsOn: '2026-03-06', endsOn: '2026-04-05' })
    expect(periodContaining('2026-04-06', 1, '04-06')).toEqual({ startsOn: '2026-04-06', endsOn: '2026-05-05' })
    expect(periodContaining('2027-01-02', 3, '04-06')).toEqual({ startsOn: '2026-10-06', endsOn: '2027-01-05' })
  })
})

describe('periodLabel', () => {
  it('names a calendar month, a run of months, or a span of dates', () => {
    expect(periodLabel('2026-10-01', '2026-10-31')).toBe('October 2026')
    expect(periodLabel('2026-11-01', '2027-01-31')).toBe('Nov 2026 to Jan 2027')
    expect(periodLabel('2026-04-06', '2026-05-05')).toBe('6 Apr 2026 to 5 May 2026')
  })
})

describe('periodName', () => {
  const next = (date: string, days: number) => new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10) // not-policy: a test's calendar
  const words = { monthYear: (d: string) => `month ${d}`, monthBrief: (d: string) => `brief ${d}`, day: (d: string) => `day ${d}`, addDays: next, range: (from: string, to: string) => `${from} to ${to}` }
  it('names one month, a run of whole months, or a span of days, in the kit\'s words', () => {
    expect(periodName('2026-10-01', '2026-10-31', words)).toBe('month 2026-10-01')
    expect(periodName('2028-02-01', '2028-02-29', words)).toBe('month 2028-02-01')
    expect(periodName('2026-11-01', '2027-01-31', words)).toBe('brief 2026-11-01 to brief 2027-01-31')
    expect(periodName('2026-04-06', '2026-05-05', words)).toBe('day 2026-04-06 to day 2026-05-05')
    expect(periodName('2026-10-01', '2026-10-30', words)).toBe('day 2026-10-01 to day 2026-10-30')
  })
})

describe('taxRate', () => {
  it('writes basis points as a percentage in the language', () => {
    expect([taxRate(2000, 'en-GB'), taxRate(500, 'en-GB'), taxRate(1250, 'en-GB'), taxRate(1250, 'fr-FR')]).toEqual(['20%', '5%', '12.5%', '12,5 %'])
  })
})
