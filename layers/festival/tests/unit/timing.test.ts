// Part 3: running and over are worked out from a festival's days, never stored.
import { describe, expect, it } from 'vitest'
import { clockOf, datesFrom, minutesOf, timing } from '../../shared/festival'

const days = ['2027-06-12', '2027-06-13'].map(operatingDay => ({ operatingDay, label: null, gridFrom: null, gridUntil: null, note: null }))

describe('festival timing', () => {
  it('is not begun before its first day', () => {
    expect(timing(days, '2027-06-11')).toEqual({ running: false, over: false, started: false })
  })
  it('is running on any of its days', () => {
    expect(timing(days, '2027-06-13')).toEqual({ running: true, over: false, started: true })
  })
  it('is over once its last day has passed', () => {
    expect(timing(days, '2027-06-14')).toEqual({ running: false, over: true, started: true })
  })
  it('is never running or over with no days', () => {
    expect(timing([], '2027-06-14')).toEqual({ running: false, over: false, started: false })
  })
})

describe('grid bounds', () => {
  it('reads minutes as a clock, after midnight as the clock does', () => {
    expect(clockOf(600)).toBe('10:00')
    expect(clockOf(1470)).toBe('00:30')
    expect(clockOf(null)).toBe('')
  })
  it('puts a foot at or before the top after midnight', () => {
    expect(minutesOf('23:00', 600)).toBe(1380)
    expect(minutesOf('01:30', 600)).toBe(1530)
    expect(minutesOf('nonsense')).toBeNull()
  })
})

describe('season dates', () => {
  it('lists every date, both ends included, across a clock change', () => {
    expect(datesFrom('2027-03-27', '2027-03-29')).toEqual(['2027-03-27', '2027-03-28', '2027-03-29'])
    expect(datesFrom('2027-06-12', '2027-06-12')).toEqual(['2027-06-12'])
  })
})
