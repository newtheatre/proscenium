// The Small Donations Scheme's arithmetic (SD5, SD6): tax years from 6 April, the lowest of three
// limits less what earlier claims took, a cap per community building, refunds owed back, and the
// two-year deadline.
import { describe, expect, it } from 'vitest'
import { smallDeadline, taxYearOf, topUp } from '../../server/small-donation-years'

const base = { poolsMinor: [600_000], capMinor: 800_000, matchingMinor: 5_000_000, earlierMinor: 0, owedBackMinor: 0, ratePercent: 25 }

describe('tax years', () => {
  it('start on 6 April and end on 5 April', () => {
    expect(taxYearOf('2026-04-05')).toEqual({ label: '2025-26', start: '2025-04-06', end: '2026-04-05' })
    expect(taxYearOf('2026-04-06')).toEqual({ label: '2026-27', start: '2026-04-06', end: '2027-04-05' })
    expect(taxYearOf('2099-12-31').label).toBe('2099-00')
  })

  it('give two years from the end of the tax year to claim', () => {
    expect(smallDeadline('2024-10-01')).toBe('2027-04-05')
  })
})

describe('topUp (SD5)', () => {
  it('claims every small gift within the limits, the top-up rounded down', () => {
    expect(topUp({ ...base, poolsMinor: [1001] })).toEqual({ deductedMinor: 0, totalMinor: 1001, topupMinor: 250 })
  })

  it('stops at the annual cap, at ten times the Gift Aid gifts, and at what earlier claims left', () => {
    expect(topUp({ ...base, poolsMinor: [900_000] }).totalMinor).toBe(800_000)
    expect(topUp({ ...base, matchingMinor: 50_000 }).totalMinor).toBe(50_000)
    expect(topUp({ ...base, earlierMinor: 700_000 }).totalMinor).toBe(100_000)
    expect(topUp({ ...base, earlierMinor: 900_000 }).totalMinor).toBe(0)
  })

  it('gives each community building a cap of its own, for the gifts collected in it', () => {
    expect(topUp({ ...base, poolsMinor: [900_000, 500_000, 0] }).totalMinor).toBe(1_300_000)
    expect(topUp({ ...base, poolsMinor: [900_000, 900_000] }).totalMinor).toBe(1_600_000)
    expect(topUp({ ...base, poolsMinor: [900_000, 900_000], matchingMinor: 1_000_000 }).totalMinor).toBe(1_000_000)
  })

  it('takes small gifts refunded after an earlier claim off this one (SD4)', () => {
    expect(topUp({ ...base, poolsMinor: [5000], owedBackMinor: 1000 })).toEqual({ deductedMinor: 1000, totalMinor: 4000, topupMinor: 1000 })
    expect(topUp({ ...base, poolsMinor: [500], owedBackMinor: 1000 })).toEqual({ deductedMinor: 500, totalMinor: 0, topupMinor: 0 })
  })
})
