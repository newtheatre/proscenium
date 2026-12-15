// The terms a form is offered on (part 17): what the windows start from, what they send, what the
// terms come to at a moment, and which place a first publish asks about.
import { describe, expect, it } from 'vitest'
import { formsPlaceName, formsPlaceToAsk, formsTermsBody, formsTermsFrom, formsTermsState, type FormsPlace } from '../../app/utils/forms-terms'

const NOW = Date.UTC(2027, 0, 10, 12)
const HOUR = 3_600_000
const place = (more: Partial<FormsPlace> = {}): FormsPlace => ({ slot: 'awards.nomination', label: 'awards.forms.nomination.label', subject: 'awt_1', name: 'Fellowship', ...more })

describe('the terms a window starts from', () => {
  it('offers a new link to anyone, and a new place to people signed in', () => {
    expect(formsTermsFrom(null, false)).toMatchObject({ audience: 'anyone', taking: true, opensAt: null })
    expect(formsTermsFrom(null, true)).toMatchObject({ audience: 'signed_in', taking: true, closesAt: null })
  })
  it('reads stored terms, a paused place as not taking responses', () => {
    expect(formsTermsFrom({ audience: 'anyone', opensAt: NOW, closesAt: null, responseCap: 20, onePerPerson: true, status: 'paused' }, true))
      .toEqual({ audience: 'anyone', opensAt: NOW, closesAt: null, responseCap: 20, onePerPerson: true, taking: false })
  })
})

describe('what is sent', () => {
  const off = { ...formsTermsFrom(null, true), taking: false }
  it('pauses a place that is not taking responses', () => {
    expect(formsTermsBody(off, true).status).toBe('paused')
  })
  it('never pauses a link, whose own control does that', () => {
    expect(formsTermsBody(off, false).status).toBe('active')
  })
})

describe('what terms come to', () => {
  const at = (opensAt: number | null, closesAt: number | null, status = 'active') => formsTermsState({ opensAt, closesAt, status }, NOW)
  it('is open with no dates, or between them', () => {
    expect(at(null, null)).toBe('open')
    expect(at(NOW - HOUR, NOW + HOUR)).toBe('open')
  })
  it('is not open yet before it opens, and closed once it has closed', () => {
    expect(at(NOW + HOUR, null)).toBe('not-yet')
    expect(at(null, NOW)).toBe('closed')
  })
  it('is paused whatever its dates while it is not taking responses', () => {
    expect(at(NOW + HOUR, null, 'paused')).toBe('paused')
  })
})

describe('the place a first publish asks about', () => {
  it('is the one place a draft started for a record holds', () => {
    expect(formsPlaceToAsk([place()], { first: true, record: false })).toEqual(place())
  })
  it('is none after the first publish, for custom fields, or for a form in several places', () => {
    expect(formsPlaceToAsk([place()], { first: false, record: false })).toBeNull()
    expect(formsPlaceToAsk([place({ subject: '*' })], { first: true, record: true })).toBeNull()
    expect(formsPlaceToAsk([place({ subject: '*' })], { first: true, record: false })).toBeNull()
    expect(formsPlaceToAsk([place(), place({ subject: 'awt_2' })], { first: true, record: false })).toBeNull()
    expect(formsPlaceToAsk([], { first: true, record: false })).toBeNull()
  })
})

describe('a place by name', () => {
  const t = (key: string, params?: Record<string, string | number>) => params ? `${key}(${Object.values(params).join('|')})` : key.split('.').at(-2)!
  it('names the slot and the record where there is one', () => {
    expect(formsPlaceName(place(), t)).toBe('forms.screens.places.named(nomination|Fellowship)')
  })
  it('names the slot alone otherwise', () => {
    expect(formsPlaceName(place({ name: null }), t)).toBe('nomination')
  })
})
