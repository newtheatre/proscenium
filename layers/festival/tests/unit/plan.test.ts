import { describe, expect, it } from 'vitest'
import { clashesOf } from '../../shared/plan'
import type { Clashable } from '../../shared/plan'

const MIN = 60_000
const at = Date.UTC(2027, 5, 12, 18)
const event = (id: string, start: number, minutes: number, over: Partial<Clashable> = {}): Clashable =>
  ({ id, startsAt: at + start * MIN, endsAt: at + (start + minutes) * MIN, dropIn: false, cancelled: false, venueId: 'v1', ...over })

describe('clashes in my plan (PL-3)', () => {
  it('marks overlapping timed events on both sides', () => {
    const { with: found, pairs } = clashesOf([event('a', 0, 60), event('b', 30, 60), event('c', 120, 30)], 10 * MIN)
    expect(pairs).toBe(1)
    expect(found.get('a')).toEqual(['b'])
    expect(found.get('b')).toEqual(['a'])
    expect(found.has('c')).toBe(false)
  })

  it('needs the travel time between venues, but none between two spaces of one venue', () => {
    const near = clashesOf([event('a', 0, 60), event('b', 65, 30)], 10 * MIN)
    expect(near.pairs).toBe(0)
    const apart = clashesOf([event('a', 0, 60), event('b', 65, 30, { venueId: 'v2' })], 10 * MIN)
    expect(apart.pairs).toBe(1)
    const enough = clashesOf([event('a', 0, 60), event('b', 70, 30, { venueId: 'v2' })], 10 * MIN)
    expect(enough.pairs).toBe(0)
  })

  it('never counts a drop-in or a cancelled event', () => {
    const { pairs } = clashesOf([event('a', 0, 240, { dropIn: true }), event('b', 30, 60), event('c', 40, 60, { cancelled: true })], 10 * MIN)
    expect(pairs).toBe(0)
  })

  it('finds an event inside a longer one, and every pair among three', () => {
    const { with: found, pairs } = clashesOf([event('a', 0, 180), event('b', 30, 30), event('c', 45, 30)], 0)
    expect(pairs).toBe(3)
    expect(found.get('a')).toEqual(['b', 'c'])
  })
})
