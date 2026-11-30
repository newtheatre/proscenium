// When a schedule sends next (REP-14, IE-30, rules S2 and S3): the first slot after a moment, in the
// theatre's time zone, so a slot missed while the site was down is skipped, never caught up.
import { describe, expect, it } from 'vitest'
import { lastPeriod, nextSlot } from '../../layers/core/kit/cadence'

const cal = { timeZone: 'Europe/London', yearEnd: '07-31', seasonEnds: ['2026-12-12', '2027-03-20'] }
const at = (iso: string) => Date.parse(iso)
const iso = (ms: number | null) => ms === null ? null : new Date(ms).toISOString()

describe('the next slot', () => {
  it('sends weekly on its day at its time, the same day when the time is still to come', () => {
    // Sunday 29 November 2026; Monday is day 1.
    expect(iso(nextSlot({ cadence: 'weekly', onDay: 1, sendAt: '07:00' }, at('2026-11-29T12:00:00Z'), cal))).toBe('2026-11-30T07:00:00.000Z')
    expect(iso(nextSlot({ cadence: 'weekly', onDay: 1, sendAt: '07:00' }, at('2026-11-30T06:59:00Z'), cal))).toBe('2026-11-30T07:00:00.000Z')
    expect(iso(nextSlot({ cadence: 'weekly', onDay: 1, sendAt: '07:00' }, at('2026-11-30T07:00:00Z'), cal))).toBe('2026-12-07T07:00:00.000Z')
  })
  it('keeps to the local time across a change of the clocks', () => {
    expect(iso(nextSlot({ cadence: 'weekly', onDay: 1, sendAt: '07:00' }, at('2027-03-25T12:00:00Z'), cal))).toBe('2027-03-29T06:00:00.000Z')
  })
  it('sends monthly on its day, this month or the next', () => {
    expect(iso(nextSlot({ cadence: 'monthly', onDay: 1, sendAt: '09:30' }, at('2026-11-29T12:00:00Z'), cal))).toBe('2026-12-01T09:30:00.000Z')
    expect(iso(nextSlot({ cadence: 'monthly', onDay: 28, sendAt: '09:30' }, at('2026-12-28T09:30:00Z'), cal))).toBe('2027-01-28T09:30:00.000Z')
  })
  it('skips a slot missed long ago rather than catching it up (S3)', () => {
    expect(iso(nextSlot({ cadence: 'weekly', onDay: 3, sendAt: '07:00' }, at('2026-12-31T08:00:00Z'), cal))).toBe('2027-01-06T07:00:00.000Z')
  })
  it('sends the day after the committee year ends, and the day after each season ends', () => {
    expect(iso(nextSlot({ cadence: 'committee-year-end', onDay: null, sendAt: '07:00' }, at('2026-11-29T12:00:00Z'), cal))).toBe('2027-08-01T06:00:00.000Z')
    expect(iso(nextSlot({ cadence: 'season-end', onDay: null, sendAt: '07:00' }, at('2026-11-29T12:00:00Z'), cal))).toBe('2026-12-13T07:00:00.000Z')
    expect(iso(nextSlot({ cadence: 'season-end', onDay: null, sendAt: '07:00' }, at('2026-12-13T07:00:00Z'), cal))).toBe('2027-03-21T07:00:00.000Z')
  })
  it('has no slot once every season has ended', () => {
    expect(nextSlot({ cadence: 'season-end', onDay: null, sendAt: '07:00' }, at('2027-04-01T00:00:00Z'), cal)).toBeNull()
  })

  it('works out last week from the theatre\'s first day of the week, and last month', () => {
    // Monday 30 November 2026.
    expect(lastPeriod('last-week', '2026-11-30', 1)).toEqual({ from: '2026-11-23', to: '2026-11-29' })
    expect(lastPeriod('last-week', '2026-11-30', 0)).toEqual({ from: '2026-11-22', to: '2026-11-28' })
    expect(lastPeriod('last-month', '2026-12-03', 1)).toEqual({ from: '2026-11-01', to: '2026-11-30' })
    expect(lastPeriod('last-month', '2027-01-01', 1)).toEqual({ from: '2026-12-01', to: '2026-12-31' })
  })
})
