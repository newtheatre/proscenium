// MEM-10: how a scheme's terms read, on My account and in the public component, and which schemes a page picks.
import { describe, expect, it } from 'vitest'
import { chosenSchemes, schemeTerms, type OfferedScheme } from '../../app/utils/membership-join'

const words = { money: (f: { amountMinor: number }) => `£${(f.amountMinor / 100).toFixed(2)}`, free: 'Free', noEnd: 'No end date' } // not-policy: a test's money
const scheme = (over: Partial<OfferedScheme>): OfferedScheme => ({ id: 'a', key: 'a', name: 'A', summary: null, side: 'audience', joinMode: 'apply', options: [], fee: null, requiresPayment: false, online: true, asksFor: null, ...over })

describe('a scheme\'s terms', () => {
  it('gives each length its price, a free scheme as free and one with no lengths as having no end', () => {
    const paid = scheme({ requiresPayment: true, options: [{ id: 'y', name: 'One year', fee: { amountMinor: 1000, currency: 'GBP' } }, { id: 't', name: 'Three years', fee: { amountMinor: 2500, currency: 'GBP' } }] })
    expect(schemeTerms(paid, words)).toBe('One year, £10.00 · Three years, £25.00')
    expect(schemeTerms(scheme({ options: [{ id: 'y', name: 'One year', fee: null }] }), words)).toBe('One year, Free')
    expect(schemeTerms(scheme({}), words)).toBe('No end date, Free')
  })

  it('never calls a scheme free that checks a list or takes a fee it cannot price', () => {
    expect(schemeTerms(scheme({ asksFor: 'Student ID', options: [{ id: 'y', name: 'One year', fee: null }] }), words)).toBe('One year')
    expect(schemeTerms(scheme({ requiresPayment: true }), words)).toBe('No end date')
  })
})

describe('the schemes a page shows', () => {
  const all = [scheme({ id: '1', key: 'friends' }), scheme({ id: '2', key: 'students' }), scheme({ id: '3', key: 'life' })]
  it('shows every open scheme, or only those it names in its own order, skipping a key that is not open', () => {
    expect(chosenSchemes(all, undefined)).toHaveLength(3)
    expect(chosenSchemes(all, 'students, friends,closed').map(s => s.key)).toEqual(['students', 'friends'])
  })
})
