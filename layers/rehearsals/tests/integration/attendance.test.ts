// Attendance (A3, A4, A5; U-13, U-14, I-23): off by default and refused; switched on, a manager marks
// people from the call's start until seven days after its end, the first mark sets attendance_taken.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, setClock } from '#kit'
import { call, inContext, rows, server } from '../../../../tests/integration/helpers'
import attendance from '../../server/api/rehearsals/calls/[id]/attendance.put'
import readSchedule from '../../server/api/rehearsals/productions/[id]/schedule.get'
import { DAY, NOV_24, at, castMember, code, kind, manager, ok, positions, production, ready, req } from './stage'

const more = server({ 'PUT /api/rehearsals/calls/:id/attendance': attendance, 'GET /api/rehearsals/productions/:id/schedule': readSchedule })
const sm = manager()
async function mark<T = any>(callId: string, marks: unknown[]): Promise<{ status: number, body: T }> {
  const response = await call(more, 'PUT', `/api/rehearsals/calls/${callId}/attendance`, { actor: sm, body: { marks }, headers: { 'idempotency-key': newId('req') } })
  return { status: response.status, body: await response.json() as T }
}
async function setting(key: string, value: unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key as never, value as never, { reason: 'test' })
    await unit.commit()
  })
}
const marks = (callId: string) => rows<{ account_id: string, attendance: string | null, attendance_note: string | null }>('SELECT account_id, attendance, attendance_note FROM rehearsals_call_people WHERE call_id = ? ORDER BY account_id', callId)
const taken = async (callId: string) => (await rows<{ attendance_taken: number }>('SELECT attendance_taken FROM rehearsals_calls WHERE id = ?', callId))[0]!.attendance_taken

beforeAll(async () => {
  await ready()
  await positions()
})
afterAll(async () => {
  setClock(undefined)
  await setting('rehearsals.attendance.enabled', false)
})

describe('attendance (A3, A4; U-13, U-14)', () => {
  it('is refused while switched off, then taken inside the window only, leaving the unmarked unmarked', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const [ann, ben] = [await castMember(productionId, 'Ann'), await castMember(productionId, 'Ben')]
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', {
      productionId, kindTermId: await kind(), title: null, startsAt: at(0, 19), endsAt: at(0, 22), bookableId: null, place: 'The studio', notes: null, privateNotes: null,
      people: [ann, ben].map(accountId => ({ accountId, fromAt: null, untilAt: null })),
    }))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))

    setClock(at(0, 20))
    const off = await mark(callId, [{ accountId: ann, attendance: 'present' }])
    expect([off.status, code(off)]).toEqual([409, 'rehearsals.attendance.off'])
    await setting('rehearsals.attendance.enabled', true)

    setClock(at(0, 18))
    expect(code(await mark(callId, [{ accountId: ann, attendance: 'present' }]))).toBe('rehearsals.attendance.window')
    setClock(at(0, 19, 5))
    ok(await mark(callId, [{ accountId: ann, attendance: 'late', note: 'Bus' }]))
    expect(await marks(callId)).toEqual(expect.arrayContaining([
      { account_id: ann, attendance: 'late', attendance_note: 'Bus' },
      { account_id: ben, attendance: null, attendance_note: null },
    ]))
    expect(await taken(callId)).toBe(1)
    const read = await call(more, 'GET', `/api/rehearsals/productions/${productionId}/schedule`, { actor: sm })
    const seen = await read.json() as { attendance: boolean, calls: { people: { accountId: string, attendance: string | null }[] }[] }
    expect(seen.attendance).toBe(true)
    expect(seen.calls[0]!.people).toEqual(expect.arrayContaining([expect.objectContaining({ accountId: ann, attendance: 'late' }), expect.objectContaining({ accountId: ben, attendance: null })]))

    setClock(at(0, 22) + 7 * DAY - 60_000)
    ok(await mark(callId, [{ accountId: ann, attendance: 'present' }, { accountId: ben, attendance: 'excused' }]))
    expect((await marks(callId)).map(r => r.attendance).sort()).toEqual(['excused', 'present'])
    const stranger = await mark(callId, [{ accountId: 'acc_nobodyatall', attendance: 'present' }])
    expect([stranger.status, code(stranger)]).toEqual([422, 'rehearsals.attendance.not-called'])
    setClock(at(0, 22) + 7 * DAY + 60_000)
    expect(code(await mark(callId, [{ accountId: ben, attendance: 'absent' }]))).toBe('rehearsals.attendance.window')
  })
})
