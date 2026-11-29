// TT-4 and TT-5: what is on now and next, and the day a festival's pages open on.
import { describe, expect, it } from 'vitest'
import { isNext, isOnNow, lanesOf, nowAndNext, openingDay, OTHER } from '../../shared/timetable'
import type { TimetableEntry } from '../../shared/timetable'

const MIN = 60_000
const at = Date.UTC(2027, 5, 12, 19)
const entry = (over: Partial<TimetableEntry>): TimetableEntry => ({ id: 'p', productionSlug: 's', title: 'T', category: null, startsAt: at, endsAt: at + 60 * MIN, doorsAt: null, dropIn: false, cancelled: false, column: 'a', space: 'Studio', venueId: 'v', day: '2027-06-12', ...over })

describe('now-next', () => {
  it('counts doors to end as now', () => {
    expect(isOnNow(entry({ startsAt: at + 10 * MIN, doorsAt: at - MIN }), at)).toBe(true)
    expect(isOnNow(entry({ startsAt: at + 10 * MIN }), at)).toBe(false)
    expect(isOnNow(entry({ startsAt: at - 60 * MIN, endsAt: at }), at)).toBe(false)
  })
  it('counts a drop-in as now while open, and never a cancelled one', () => {
    expect(isOnNow(entry({ dropIn: true, startsAt: at - 120 * MIN, endsAt: at + MIN }), at)).toBe(true)
    expect(isOnNow(entry({ cancelled: true }), at)).toBe(false)
  })
  it('includes the edge of the next window', () => {
    expect(isNext(entry({ startsAt: at + 60 * MIN }), at, 60 * MIN)).toBe(true)
    expect(isNext(entry({ startsAt: at + 61 * MIN }), at, 60 * MIN)).toBe(false)
    expect(isNext(entry({ startsAt: at }), at, 60 * MIN)).toBe(false)
  })
  it('groups by column in order and leaves out quiet columns', () => {
    const columns = [{ id: 'a', label: 'A', colour: null }, { id: 'b', label: 'B', colour: null }, { id: OTHER, label: 'Other', colour: null }]
    const result = nowAndNext(columns, [entry({ id: 'now' }), entry({ id: 'soon', column: OTHER, startsAt: at + 30 * MIN })], at, 60 * MIN)
    expect(result.map(r => [r.column.id, r.now.map(e => e.id), r.next.map(e => e.id)])).toEqual([['a', ['now'], []], [OTHER, [], ['soon']]])
  })
})

describe('opening day', () => {
  const days = ['2027-06-12', '2027-06-13'].map(operatingDay => ({ operatingDay, label: null, gridFrom: null, gridUntil: null, note: null }))
  it('opens on today while running, else the next day, else the first', () => {
    expect(openingDay(days, '2027-06-13')).toBe('2027-06-13')
    expect(openingDay(days, '2027-06-01')).toBe('2027-06-12')
    expect(openingDay(days, '2027-07-01')).toBe('2027-06-12')
  })
})

describe('grid', () => {
  it('puts two overlapping blocks side by side and a later one back in the first lane', () => {
    const { lane, count } = lanesOf([entry({ id: 'a' }), entry({ id: 'b', startsAt: at + 30 * MIN }), entry({ id: 'c', startsAt: at + 60 * MIN, endsAt: at + 90 * MIN })])
    expect(count).toBe(2)
    expect([lane.get('a'), lane.get('b'), lane.get('c')]).toEqual([0, 1, 0])
  })
})
