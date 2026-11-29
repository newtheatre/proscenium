// Own times in the call editor (U4, P2): clock times become instants on the call, past midnight when
// before its start, and a unit's people are sent with their times only.
import { describe, expect, it } from 'vitest'
import { blankCallForm, callBodyOf } from '../../app/utils/callForm'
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
