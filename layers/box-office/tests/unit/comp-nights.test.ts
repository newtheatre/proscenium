// The Complimentary tickets screen puts every comp under its performance, with where it stands against the limit.
import { describe, expect, it } from 'vitest'
import type { CompEntry } from '../../app/composables/useComps'
import { compNights, limitStand } from '../../app/utils/compNights'

const comp = (id: string, performanceId: string, startsAt: number, quantity: number, createdAt = 0): CompEntry => ({
  id, state: 'issued', quantity, createdAt, decidedAt: null, orderId: null, reference: null, performanceId, show: 'Pippin', startsAt,
  band: 'Stalls', forName: 'Ash Reid', reason: 'Press', requestedBy: 'Tom Becker', decidedBy: null, route: 'asked', reservation: null,
  company: null, companyAllowance: null,
})

describe('compNights', () => {
  it('groups waiting, own and given comps under the performance they are for', () => {
    const { coming } = compNights({ waiting: [comp('w', 'p1', 200, 2)], yours: [comp('y', 'p1', 200, 1)], given: [comp('g', 'p1', 200, 3), comp('h', 'p2', 300, 1)], cap: 10, now: 100 })
    expect(coming.map(n => [n.performanceId, n.waiting.map(r => r.id), n.yours.map(r => r.id), n.given.map(r => r.id)])).toEqual([['p1', ['w'], ['y'], ['g']], ['p2', [], [], ['h']]])
  })

  it('counts tickets given and asked for, leaving your own requests out of what is asked', () => {
    const [night] = compNights({ waiting: [comp('w', 'p1', 200, 2)], yours: [comp('y', 'p1', 200, 5)], given: [comp('g', 'p1', 200, 3), comp('h', 'p1', 200, 4)], cap: 10, now: 100 }).coming
    expect([night!.givenCount, night!.askedCount]).toEqual([7, 2])
  })

  it('shows performances coming up soonest first and earlier ones latest first', () => {
    const { coming, earlier } = compNights({ waiting: [], yours: [], given: [comp('a', 'late', 500, 1), comp('b', 'soon', 300, 1), comp('c', 'old', 10, 1), comp('d', 'older', 5, 1)], cap: null, now: 100 })
    expect(coming.map(n => n.performanceId)).toEqual(['soon', 'late'])
    expect(earlier.map(n => n.performanceId)).toEqual(['old', 'older'])
  })

  it('lists the comps given for one performance newest first', () => {
    const [night] = compNights({ waiting: [], yours: [], given: [comp('old', 'p1', 200, 1, 1), comp('new', 'p1', 200, 1, 2)], cap: null, now: 100 }).coming
    expect(night!.given.map(r => r.id)).toEqual(['new', 'old'])
  })
})

describe('limitStand', () => {
  it('reads no limit, within, near and over, counting what is asked as if approved', () => {
    expect(limitStand(9, 5, null)).toBe('no-limit')
    expect(limitStand(3, 1, 10)).toBe('within')
    expect(limitStand(6, 2, 10)).toBe('near')
    expect(limitStand(8, 2, 10)).toBe('near')
    expect(limitStand(8, 3, 10)).toBe('over')
  })
})
