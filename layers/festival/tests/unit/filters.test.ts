import { describe, expect, it } from 'vitest'
import { filtersFromQuery, filtersToQuery, matches, NO_FILTERS } from '../../shared/filters'
import type { TimetableEntry } from '../../shared/timetable'

const MIN = 60_000
const at = Date.UTC(2027, 5, 12, 18)
const entry = (over: Partial<TimetableEntry> = {}): TimetableEntry => ({
  id: 'p', productionSlug: 's', title: 'Brass Quintet', category: 'Music', startsAt: at, endsAt: at + 45 * MIN, doorsAt: null, dropIn: false, cancelled: false,
  column: 'studio', space: 'Studio', venueId: 'v', day: '2027-06-12', from: 19 * 60, until: 19 * 60 + 45,
  collections: [{ id: 'col_a', name: 'Family' }], access: [{ id: 'trm_bsl', label: 'BSL' }], lineUp: ['Jo Horn'], getIn: 'free', ...over,
})

describe('timetable filters (TT-6)', () => {
  it('matches any choice within a kind and every kind across kinds', () => {
    const e = entry()
    expect(matches(e, { ...NO_FILTERS, category: ['Music', 'Comedy'] })).toBe(true)
    expect(matches(e, { ...NO_FILTERS, category: ['Comedy'] })).toBe(false)
    expect(matches(e, { ...NO_FILTERS, category: ['Music'], getIn: ['tickets'] })).toBe(false)
    expect(matches(e, { ...NO_FILTERS, collection: ['col_a'], access: ['trm_bsl'], column: ['studio'], getIn: ['free', 'turn-up'] })).toBe(true)
  })

  it('sorts by length into under 30 minutes, 30 to 60, and over an hour', () => {
    expect(matches(entry({ endsAt: at + 20 * MIN }), { ...NO_FILTERS, length: ['short'] })).toBe(true)
    expect(matches(entry({ endsAt: at + 60 * MIN }), { ...NO_FILTERS, length: ['medium'] })).toBe(true)
    expect(matches(entry({ endsAt: at + 61 * MIN }), { ...NO_FILTERS, length: ['long'] })).toBe(true)
  })

  it('keeps timed events starting in the time range, and drop-in ones open during it', () => {
    const range = { ...NO_FILTERS, from: 18 * 60, until: 19 * 60 }
    expect(matches(entry(), range)).toBe(false)
    expect(matches(entry({ from: 18 * 60 + 30 }), range)).toBe(true)
    expect(matches(entry({ dropIn: true, from: 12 * 60, until: 20 * 60 }), range)).toBe(true)
    expect(matches(entry(), { ...NO_FILTERS, kind: ['drop-in'] })).toBe(false)
  })

  it('searches titles and line-ups, every word', () => {
    expect(matches(entry(), { ...NO_FILTERS, q: 'horn brass' })).toBe(true)
    expect(matches(entry(), { ...NO_FILTERS, q: 'horn piano' })).toBe(false)
  })

  it('reads back from the address what it wrote there', () => {
    const f = { ...NO_FILTERS, category: ['Music'], getIn: ['free' as const], length: ['long' as const], from: 600, q: 'brass' }
    expect(filtersFromQuery(filtersToQuery(f))).toEqual(f)
    expect(filtersFromQuery({ in: 'bogus,free', from: '-3' })).toMatchObject({ getIn: ['free'], from: null })
  })
})
