// The grid's rows and weeks (part 5, S1): rows start on the step from midnight, and a week starts on Monday.
import { describe, expect, it } from 'vitest'
import { addDays, daysBetween, importedAt, mondayOf, rowStarts } from '../../shared/grid'

describe('the grid', () => {
  it('starts a row every step from midnight, and finds the Monday of any day', () => {
    expect(rowStarts(360)).toEqual([0, 360, 720, 1080])
    expect([mondayOf('2026-12-06'), mondayOf('2026-12-07'), mondayOf('2027-01-01')]).toEqual(['2026-11-30', '2026-12-07', '2026-12-28'])
  })

  it('steps and counts whole days across a month, a year and a clock change', () => {
    expect([addDays('2027-03-27', 2), addDays('2027-01-01', -1), addDays('2027-10-31', 1)]).toEqual(['2027-03-29', '2026-12-31', '2027-11-01'])
    expect([daysBetween('2027-03-27', '2027-03-29'), daysBetween('2026-12-31', '2027-12-31'), daysBetween('2027-01-05', '2027-01-05')]).toEqual([2, 365, 0])
  })
})

describe('a block from the person\'s calendar (S1, AV-26)', () => {
  it('runs from the tapped time across touching pieces from the same calendar, and is nothing elsewhere', () => {
    const day = { date: '2027-01-12', pieces: [
      { start: 540, end: 600, level: 'free' as const },
      { start: 600, end: 660, level: 'busy' as const, imported: 'Uni timetable' },
      { start: 660, end: 720, level: 'maybe' as const, imported: 'Uni timetable' },
      { start: 720, end: 780, level: 'busy' as const, imported: 'Work' },
    ] }
    expect(importedAt(day, 690)).toEqual({ date: '2027-01-12', start: 600, end: 720, label: 'Uni timetable' })
    expect(importedAt(day, 750)).toEqual({ date: '2027-01-12', start: 720, end: 780, label: 'Work' })
    expect(importedAt(day, 545)).toBeNull()
    expect(importedAt(day, 900)).toBeNull()
  })
})
