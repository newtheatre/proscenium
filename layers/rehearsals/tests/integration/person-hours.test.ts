// I-24 (A5, RH-51; R3-27): each person's minutes at calls marked present or late, read only through
// Reports with rehearsals.person-hours.read, audited; nothing while attendance is off.
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { changeSetting, createUnit, newId, nowMs, setClock, type Actor } from '#kit'
import { runInContext } from '#kit/context'
import { isRefusal } from '#kit/refusal'
import { readPersonMeasure } from '../../../core/server/measures/people'
import { call, env, inContext, person, rows, server, setModule } from '../../../../tests/integration/helpers'
import attendance from '../../server/api/rehearsals/calls/[id]/attendance.put'
import { NOV_24, at, castMember, kind, manager, ok, positions, production, ready, req } from './stage'

const more = server({ 'PUT /api/rehearsals/calls/:id/attendance': attendance })
const sm = manager()
const reader = person(['reports.people.view', 'rehearsals.person-hours.read'])
async function setting(key: string, value: unknown) {
  await inContext(async () => {
    const unit = createUnit()
    await changeSetting(unit.view(), key as never, value as never, { reason: 'test' })
    await unit.commit()
  })
}
// The calls fall in December, so the reader confirms it is them on the test clock.
const read = (who: Actor, productionId: string) => {
  const actor = { ...who, reassertedAt: nowMs() }
  return runInContext({ env, actor, cache: {}, requestId: newId('req'), module: 'reports' },
    () => readPersonMeasure('rehearsals.person-hours-attended', { from: '2026-12-01', to: '2026-12-31', scope: { production: productionId } }, actor))
}

beforeAll(async () => {
  await ready()
  await positions()
  await setModule('reports', true)
})
afterAll(async () => {
  setClock(undefined)
  await setting('rehearsals.attendance.enabled', false)
  await setModule('reports', false)
})

describe('hours attended per person (I-24)', () => {
  it('sums own times at calls marked present or late, only with attendance on, only for Reports with the ability', async () => {
    setClock(NOV_24)
    const { productionId } = await production()
    const [ann, ben, cat] = [await castMember(productionId, 'Ann'), await castMember(productionId, 'Ben'), await castMember(productionId, 'Cat')]
    const { callId } = ok(await req(sm, 'POST', '/api/rehearsals/calls', {
      productionId, kindTermId: await kind(), title: null, startsAt: at(0, 19), endsAt: at(0, 22), bookableId: null, place: 'The studio', notes: null, privateNotes: null,
      people: [{ accountId: ann, fromAt: null, untilAt: null }, { accountId: ben, fromAt: at(0, 20), untilAt: null }, { accountId: cat, fromAt: null, untilAt: null }],
    }))
    ok(await req(sm, 'POST', `/api/rehearsals/calls/${callId}/publish`, {}))
    expect(await read(reader, productionId)).toEqual({ state: 'ok', rows: [] })

    await setting('rehearsals.attendance.enabled', true)
    setClock(at(0, 22, 30))
    const marks = [{ accountId: ann, attendance: 'present' }, { accountId: ben, attendance: 'late' }, { accountId: cat, attendance: 'absent' }]
    ok(await call(more, 'PUT', `/api/rehearsals/calls/${callId}/attendance`, { actor: sm, body: { marks }, headers: { 'idempotency-key': newId('req') } }))
    const answer = await read(reader, productionId)
    expect(answer.state === 'ok' && [...answer.rows].sort((a, b) => a.value - b.value)).toEqual([{ person: ben, value: 120 }, { person: ann, value: 180 }])
    const [audit] = await rows<{ ability: string }>('SELECT ability FROM core_audit WHERE actor_account_id = ? AND action = \'read\'', reader.accountId!)
    expect(audit).toEqual({ ability: 'rehearsals.person-hours.read' })

    const without = person(['reports.people.view'])
    const refused = await read(without, productionId).then(() => null, (e: unknown) => isRefusal(e) ? e.code : e)
    expect(refused).toBe('core.access.denied')
  })
})
