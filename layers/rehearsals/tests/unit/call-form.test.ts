// Own times in the call editor (U4, P2): clock times become instants on the call, past midnight when
// before its start, and a unit's people are sent with their times only.
import { describe, expect, it } from 'vitest'
import { blankCallForm, callBodyOf, callFormOf, newCallForm } from '../../app/utils/callForm'
import { rehearsalsInitials } from '../../app/utils/strip'
import type { SeenCall } from '../../server/schedule-view'

const zone = 'Europe/London'
const at = (iso: string) => Date.parse(iso)
const form = { ...blankCallForm(), kindTermId: 'term_1', day: '2026-12-10', from: '22:00', until: '01:00', place: 'Studio', people: ['acc_ann'] }
const saved = {
  id: 'rhcl_1', kindTermId: 'term_1', title: null, startsAt: at('2026-12-10T22:00:00Z'), endsAt: at('2026-12-11T01:00:00Z'), bookableId: null, place: 'Studio', notes: null, privateNotes: null,
  units: [{ unitId: 'rhun_1', atLocal: null }],
  people: [{ accountId: 'acc_ann', source: 'added', fromAt: null, untilAt: null }, { accountId: 'acc_ben', source: 'unit', fromAt: null, untilAt: null }],
} as unknown as SeenCall

describe('own times (U4)', () => {
  it('places a time before the call\'s start after midnight, and sends a unit\'s person as times only', () => {
    const body = callBodyOf({ ...form, units: ['rhun_1'], times: { acc_ann: { from: '23:00', until: '' }, acc_ben: { from: '', until: '00:30' } } }, saved, zone, false)
    expect(body.people).toEqual([
      { accountId: 'acc_ann', fromAt: at('2026-12-10T23:00:00Z'), untilAt: null },
      { accountId: 'acc_ben', fromAt: null, untilAt: at('2026-12-11T00:30:00Z'), timesOnly: true },
    ])
  })

  it('leaves the lineup out when nothing in it or in anyone\'s times changed', () => {
    expect(callBodyOf({ ...form, units: ['rhun_1'], times: {} }, saved, zone, false)).not.toHaveProperty('people')
  })
})

describe('filling the editor (P2)', () => {
  it('starts a new call at the schedule\'s usual time and length, round midnight, in its usual room', () => {
    const schedule = { defaultStart: '22:30', defaultLengthMinutes: 150, defaultBookableId: 'bkb_1', defaultPlace: null } as never
    expect(newCallForm(schedule, 'term_1', '2026-12-10')).toMatchObject({ kindTermId: 'term_1', day: '2026-12-10', from: '22:30', until: '01:00', where: 'room', bookableId: 'bkb_1', place: '' })
    expect(newCallForm(null, 'term_1', '2026-12-10')).toMatchObject({ from: '19:00', until: '22:00', where: 'place' })
  })

  it('reads a saved call back, with the people added by name and everyone\'s own times', () => {
    const local = (ms: number) => new Date(ms).toISOString().slice(0, 16)
    const withTimes = { ...saved, people: [{ ...saved.people[0]!, fromAt: at('2026-12-10T23:00:00Z') }, saved.people[1]!] } as SeenCall
    expect(callFormOf(withTimes, local)).toMatchObject({ day: '2026-12-10', from: '22:00', until: '01:00', where: 'place', place: 'Studio', units: ['rhun_1'], people: ['acc_ann'], times: { acc_ann: { from: '23:00', until: '' }, acc_ben: { from: '', until: '' } } })
  })

  it('shows a person in the unavailable strip by two initials at most', () => {
    expect([rehearsalsInitials('Ann  Marie Brown'), rehearsalsInitials('cher')]).toEqual(['AM', 'C'])
  })
})
