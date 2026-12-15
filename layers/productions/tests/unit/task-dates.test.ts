// Part 8, "Anchored dates": a due date is the anchor's show day plus the offset, counted on the calendar.
import { describe, expect, it } from 'vitest'
import { addDays, dueOn } from '../../server/task-dates'

describe('task dates', () => {
  const anchors = { created: '2027-01-04', first: '2027-03-04', last: '2027-03-06' }

  it('counts days from the first performance\'s show day', () => {
    expect(dueOn('first-performance', -14, anchors)).toBe('2027-02-18')
    expect(dueOn('last-performance', 2, anchors)).toBe('2027-03-08')
    expect(dueOn('created', 7, anchors)).toBe('2027-01-11')
  })

  it('leaves a task undated until there are performances', () => {
    expect(dueOn('first-performance', -14, { created: '2027-01-04', first: null, last: null })).toBeNull()
  })

  it('crosses a clock change and a year end by whole days', () => {
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29')
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02')
  })
})
