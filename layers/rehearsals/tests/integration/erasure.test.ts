// RH-40: a person's calls and answers are in their data download, and erasing them leaves the calls
// standing for everyone else, with their own words removed and their attendance cleared.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, rows, server } from '../../../../tests/integration/helpers'
import { eraseAccount } from '../../../core/server/identity/erasure'
import { exportPlan } from '../../../core/server/identity/export'
import attendance from '../../server/api/rehearsals/calls/[id]/attendance.put'
import { NOV_24, at, castMember, kind, manager, ok, positions, production, ready, req } from './stage'

const more = server({ 'PUT /api/rehearsals/calls/:id/attendance': attendance })
const sm = manager()
async function setting(key: string, value: unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key as never, value as never, { reason: 'test' })
    await unit.commit()
  })
}

beforeAll(async () => {
  await ready()
  await positions()
})
afterAll(async () => {
  setClock(undefined)
  await setting('rehearsals.attendance.enabled', false)
})

describe('data download and erasure (RH-40)', () => {
  it('downloads the person\'s calls and answers, and erases their words and attendance without touching the call', async () => {
    const plan = await inContext(async () => exportPlan())
    expect(plan.find(t => t.table === 'rehearsals_call_people')?.columns).toEqual(expect.arrayContaining(['response', 'response_note', 'attendance']))
    expect(plan.find(t => t.table === 'rehearsals_unit_people')).toBeDefined()

    setClock(NOV_24)
    const { productionId } = await production()
    const [ann, ben] = [await castMember(productionId, 'Ann Erased'), await castMember(productionId, 'Ben Kept')]
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', {
      productionId, kindTermId: await kind(), title: 'Act 3', startsAt: at(0, 19), endsAt: at(0, 22), bookableId: null, place: 'The studio', notes: 'Bring shoes', privateNotes: null,
      people: [ann, ben].map(accountId => ({ accountId, fromAt: null, untilAt: null })),
    }))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    await rows('UPDATE rehearsals_call_people SET response = \'cannot\', response_note = \'A family wedding\' WHERE call_id = ? AND account_id = ?', callId, ann)
    await setting('rehearsals.attendance.enabled', true)
    setClock(at(0, 22, 30))
    ok(await call(more, 'PUT', `/api/rehearsals/calls/${callId}/attendance`, { actor: sm, body: { marks: [{ accountId: ann, attendance: 'excused', note: 'Wedding' }, { accountId: ben, attendance: 'present' }] }, headers: { 'idempotency-key': newId('req') } }))

    await inContext(async () => eraseAccount(ann))
    const people = await rows<{ account_id: string, response_note: string | null, attendance: string | null, attendance_note: string | null }>(
      'SELECT account_id, response_note, attendance, attendance_note FROM rehearsals_call_people WHERE call_id = ? ORDER BY attendance IS NULL', callId)
    expect(people).toEqual([
      { account_id: ben, response_note: null, attendance: 'present', attendance_note: null },
      { account_id: ann, response_note: '[removed]', attendance: null, attendance_note: '[removed]' },
    ])
    expect(await rows('SELECT state, notes FROM rehearsals_calls WHERE id = ?', callId)).toEqual([{ state: 'published', notes: 'Bring shoes' }])
  })
})
