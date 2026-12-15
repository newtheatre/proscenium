// splitVatGiven (ruling R2): a reversal's VAT is the figure worked out from the sale, shared across
// the code's entries by amount, the rest on the largest, each entry's tax signed like the entry.
import { describe, expect, it } from 'vitest'
import { splitVatGiven } from '../../server/tax'

const entry = (key: string, amountMinor: number, taxCode = 'standard') => ({ account: { key }, amountMinor, forModule: 'tickets', taxCode })

describe('splitVatGiven', () => {
  it('puts the code\'s VAT on its entries by amount and adds it to the VAT account at the code given', () => {
    const out = splitVatGiven([entry('tickets.deferred', 600), entry('tickets.income', 200)], 'output', new Map([['standard', { code: 'standard', taxMinor: 134 }]]))
    expect(out).toEqual([
      { account: { key: 'tickets.deferred' }, amountMinor: 500, forModule: 'tickets', taxCode: 'standard', taxMinor: 100 },
      { account: { key: 'tickets.income' }, amountMinor: 166, forModule: 'tickets', taxCode: 'standard', taxMinor: 34 },
      { account: { key: 'finance.vat-output' }, amountMinor: 134, forModule: 'finance', taxCode: 'standard', taxMinor: 0 },
    ].map(e => expect.objectContaining(e)))
  })

  it('keeps a fee kept back signed against the refund, and posts nothing for a sale that carried no VAT', () => {
    const fee = splitVatGiven([entry('tickets.deferred', 1200), entry('tickets.fees', -120)], 'output', new Map([['standard', { code: 'standard', taxMinor: 180 }]]))
    expect(fee.map(e => [e.amountMinor, e.taxMinor])).toEqual([[1000, 200], [-100, -20], [180, 0]])
    const unregistered = splitVatGiven([entry('tickets.income', 1200)], 'output', new Map([['standard', { code: 'none', taxMinor: 0 }]]))
    expect(unregistered).toEqual([expect.objectContaining({ amountMinor: 1200, taxCode: 'none', taxMinor: 0 })])
  })
})
