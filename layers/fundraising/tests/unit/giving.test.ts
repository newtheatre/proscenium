// The donor's declaration in force, the total a person has given, when a public name and amount are asked for,
// the amount a link to Give starts on, and where Try again goes.
import { describe, expect, it } from 'vitest'
import { declarationInForce, giveAgainPath, givenInAll, publicThanks, startingAmount } from '../../shared/giving'

describe('declarationInForce', () => {
  it('finds an enduring declaration with no end, or one that ends after today', () => {
    const open = { id: 'a', kind: 'enduring', endsOn: null }
    const later = { id: 'b', kind: 'enduring', endsOn: '2027-01-01' }
    expect(declarationInForce([{ id: 'c', kind: 'single', endsOn: null }, open], '2026-12-06')).toBe(open)
    expect(declarationInForce([later], '2026-12-06')).toBe(later)
  })

  it('finds none once it has ended, or when every declaration covers a single gift', () => {
    expect(declarationInForce([{ kind: 'enduring', endsOn: '2026-12-06' }], '2026-12-06')).toBeUndefined()
    expect(declarationInForce([{ kind: 'single', endsOn: null }], '2026-12-06')).toBeUndefined()
    expect(declarationInForce([], '2026-12-06')).toBeUndefined()
  })
})

describe('givenInAll', () => {
  const gift = (state: string, amountMinor: number, refundedMinor = 0, currency = 'GBP') => ({ state, amountMinor, refundedMinor, currency })

  it('adds received gifts, less refunds, and leaves out gifts not received', () => {
    expect(givenInAll([gift('received', 10000), gift('refunded', 5000, 5000), gift('received', 2500, 500), gift('pending', 9900)])).toEqual({ minor: 12000, currency: 'GBP' })
  })

  it('gives no total for no gifts, or for gifts in more than one currency', () => {
    expect(givenInAll([])).toBeUndefined()
    expect(givenInAll([gift('pending', 100)])).toBeUndefined()
    expect(givenInAll([gift('received', 100), gift('received', 100, 0, 'EUR')])).toBeUndefined()
  })
})

describe('publicThanks', () => {
  it('asks for a public name only on a campaign that lists donors', () => {
    expect(publicThanks(null, 'The Smiths')).toEqual({ asksName: false, mayShowAmount: false })
    expect(publicThanks({ listNames: false, listAmounts: 'exact' }, 'The Smiths')).toEqual({ asksName: false, mayShowAmount: false })
    expect(publicThanks({ listNames: true, listAmounts: 'none' }, 'The Smiths')).toEqual({ asksName: true, mayShowAmount: false })
  })

  it('offers to show the amount only beside a name, on a campaign that shows amounts', () => {
    expect(publicThanks({ listNames: true, listAmounts: 'band' }, 'The Smiths')).toEqual({ asksName: true, mayShowAmount: true })
    expect(publicThanks({ listNames: true, listAmounts: 'exact' }, '  ')).toEqual({ asksName: true, mayShowAmount: false })
  })
})

describe('startingAmount', () => {
  it('chooses the amount button a link names, or Other with the amount typed in', () => {
    expect(startingAmount('1000', [500, 1000, 2500])).toEqual({ amountMinor: 1000, other: false })
    expect(startingAmount('1200', [500, 1000, 2500])).toEqual({ amountMinor: 1200, other: true })
  })

  it('chooses nothing for a link with no amount, or one that is not a whole number of pence above nought', () => {
    for (const raw of [undefined, '', '0', '-500', '10.50', '1e3', 'ten', '99999999999999999999'])
      expect(startingAmount(raw, [500, 1000])).toEqual({ amountMinor: null, other: false })
  })
})

describe('giveAgainPath', () => {
  it('goes back to the same appeal, or else the same fund', () => {
    expect(giveAgainPath({ fundId: 'fnd_1', campaignSlug: 'roof-appeal' })).toBe('/support/give?campaign=roof-appeal')
    expect(giveAgainPath({ fundId: 'fnd_1', campaignSlug: null })).toBe('/support/give?fund=fnd_1')
  })
})
