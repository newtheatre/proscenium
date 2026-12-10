// What a linked till does with the sale the room passes it, case by case: nothing, pass on its own,
// ask the seller, or take the room's.
import { describe, expect, it } from 'vitest'
import { answered, contentOf, reconcile, type LinkedTill, type SharedSale } from '../../shared/till-link'

const sale = (over: Partial<SharedSale> = {}): SharedSale => ({ rev: 1, by: 'tablet', inputs: { gallery: { count: 3 } }, pricing: { codes: [], staff: [] }, sale: null, ...over })
const empty = (over: Partial<SharedSale> = {}) => sale({ inputs: {}, ...over })
const paying = (intentId: string, over: Partial<SharedSale> = {}) => sale({ sale: { intentId, by: 'tablet', held: [], splitting: false }, ...over })
const here = (over: Partial<LinkedTill> = {}): LinkedTill => ({ id: 'here', page: 'p1', solo: false, rev: 1, mine: empty({ by: 'here' }), finished: null, ...over })
const items = sale({ by: 'here', page: 'p1', inputs: { gallery: { count: 2 } } })

describe('what the room kept for a device that has just arrived', () => {
  const cases: [string, SharedSale | null, Partial<LinkedTill>, ReturnType<typeof reconcile>][] = [
    ['nothing kept: this device\'s sale becomes the linked sale', null, {}, { act: 'share', mark: { rev: 1, shared: '' } }],
    ['the same as this device holds: only the place is noted', sale({ rev: 4 }), { mine: sale({ by: 'here' }) }, { act: 'ignore', mark: { rev: 4, shared: contentOf(sale()) } }],
    ['a newer place of this device\'s own is kept', sale({ rev: 2 }), { rev: 7, mine: sale({ by: 'here' }) }, { act: 'ignore', mark: { rev: 7, shared: contentOf(sale()) } }],
    ['nothing of note: this device\'s sale is passed on', empty({ rev: 6 }), { mine: items }, { act: 'share', mark: { rev: 6, shared: '' } }],
    ['both hold items: the seller chooses', sale({ rev: 3 }), { mine: items }, { act: 'ask' }],
    ['another tab of this device holds items too: the seller chooses', sale({ rev: 3, by: 'here', page: 'p2' }), { mine: items }, { act: 'ask' }],
    ['what this device said itself before is taken back up', sale({ rev: 3, by: 'here' }), { mine: items }, { act: 'take', mark: { rev: 3, shared: contentOf(sale()) }, settles: true }],
    ['the room holds a payment and this device only items: the payment is taken up', paying('int_1', { rev: 3 }), { mine: items }, { act: 'take', mark: { rev: 3, shared: contentOf(paying('int_1')) }, settles: true }],
    ['this device is taking a payment: it is not set aside', sale({ rev: 3 }), { mine: paying('int_2', { by: 'here' }) }, { act: 'ignore' }],
    ['this device holds nothing: the room\'s sale is taken up', sale({ rev: 3 }), {}, { act: 'take', mark: { rev: 3, shared: contentOf(sale()) }, settles: true }],
    ['the room still holds a sale this device has finished: its own is passed on, from the later place', paying('int_1', { rev: 3 }), { rev: 5, finished: 'int_1' }, { act: 'share', mark: { rev: 5, shared: '' }, settles: true }],
  ]
  it.each(cases)('%s', (_, theirs, me, expected) => {
    expect(reconcile(theirs, true, here(me))).toEqual(expected)
  })
})

describe('what another device passes on', () => {
  const cases: [string, SharedSale | null, Partial<LinkedTill>, ReturnType<typeof reconcile>][] = [
    ['nothing: nothing to do', null, {}, { act: 'ignore' }],
    ['an older sale is ignored', sale({ rev: 1 }), { rev: 2 }, { act: 'ignore' }],
    ['a newer sale is taken up, whatever this device holds', sale({ rev: 3 }), { rev: 2, mine: items }, { act: 'take', mark: { rev: 3, shared: contentOf(sale()) }, settles: true }],
    ['at the same place, the device named later wins', sale({ rev: 2, by: 'tablet' }), { rev: 2 }, { act: 'take', mark: { rev: 2, shared: contentOf(sale()) }, settles: true }],
    ['at the same place, the device named earlier loses', sale({ rev: 2, by: 'desk' }), { rev: 2 }, { act: 'ignore' }],
    ['at the same place, a later tab of this device wins', sale({ rev: 2, by: 'here', page: 'p2' }), { rev: 2 }, { act: 'take', mark: { rev: 2, shared: contentOf(sale()) }, settles: true }],
    ['this device\'s own words come back: ignored', sale({ rev: 2, by: 'here' }), { rev: 2 }, { act: 'ignore' }],
    ['a newer sale this device has finished: its own is passed on', paying('int_1', { rev: 6 }), { rev: 5, finished: 'int_1' }, { act: 'share', mark: { rev: 6, shared: '' }, settles: true }],
  ]
  it.each(cases)('%s', (_, theirs, me, expected) => {
    expect(reconcile(theirs, false, here(me))).toEqual(expected)
  })
})

describe('a till on its own', () => {
  it('ignores the room', () => {
    expect(reconcile(sale({ rev: 9 }), false, here({ solo: true }))).toEqual({ act: 'ignore' })
    expect(reconcile(null, true, here({ solo: true }))).toEqual({ act: 'ignore' })
  })
})

describe('the seller\'s answer when both held items', () => {
  it('keeps this device\'s sale, passed on from the later place', () => {
    expect(answered('mine', sale({ rev: 5 }), here({ rev: 2, mine: items }))).toEqual({ act: 'share', mark: { rev: 5, shared: '' }, settles: true })
  })
  it('takes the other device\'s sale', () => {
    expect(answered('theirs', sale({ rev: 5 }), here({ rev: 2, mine: items }))).toEqual({ act: 'take', mark: { rev: 5, shared: contentOf(sale()) }, settles: true })
  })
})
